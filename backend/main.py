import hashlib
import hmac
import logging
import os
import secrets
import smtplib
import time
import unicodedata
from contextlib import asynccontextmanager
from decimal import Decimal, InvalidOperation
from typing import Literal

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from database import Base, engine, get_db
from email_service import enviar_correo_recuperacion
from usuarios.models.models import (
    Administrador, Cliente, CuentaEliminada, Empleado, Mensaje,
    PasswordResetToken, Pedido, PedidoItem, Producto, SesionAutenticacion,
)
from usuarios.schemas.schemas import (
    ChatIn, ChatOut, CheckoutIn, EstadoIn, EstadoPedidoIn, LoginIn, RolIn,
    LoginOut, MercadoPagoCheckoutOut, MensajeIn, PasswordIn, PasswordResetIn,
    PasswordResetRequestIn, PedidoOut, PerfilIn, PersonalIn, ProductoIn, ProductoOut,
    RegistroIn, UsuarioOut,
)
from migracion import migrar_desde_usuarios, migrar_inventario
from mercadopago_service import (
    MercadoPagoError,
    cancel_order as cancelar_order_mercadopago,
    create_checkout_order,
    get_access_token as obtener_access_token_mercadopago,
    get_order as obtener_order_mercadopago,
    verify_webhook_signature,
)
from security import crear_hash, verificar_password

MODELOS = {"Cliente": Cliente, "Administrador": Administrador, "Empleado": Empleado}
Persona = Cliente | Administrador | Empleado
MENSAJE_ELIMINADA = (
    "Tu cuenta fue eliminada por el administrador. "
    "Por favor vuelve a crearla para seguir usando TechCore."
)
logger = logging.getLogger(__name__)
MENSAJE_RECUPERACION = (
    "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña."
)


def codigo_valido(rol: str, codigo: str | None) -> bool:
    esperado = os.getenv("ADMIN_CODIGO" if rol == "Administrador" else "EMPLEADO_CODIGO", "")
    if not esperado:
        return False
    return hmac.compare_digest((codigo or "").strip().encode(), esperado.encode())


def buscar_por_correo(db: Session, correo: str):
    """Busca el correo en clientes, administradores y empleados."""
    for modelo in MODELOS.values():
        persona = db.scalar(select(modelo).where(modelo.correo == correo))
        if persona is not None:
            return persona
    return None


def _crear_pedido_con_stock(
    db: Session,
    cliente_id: int,
    items,
    *,
    estado: str,
    metodo_pago: str,
    estado_pago: str,
    referencia_pago: str,
    nombre_cliente: str,
    correo_cliente: str,
    telefono: str,
    direccion: str,
    ciudad: str,
    departamento: str,
    descontar_stock: bool,
    monto_confirmado: int | None = None,
):
    cantidades = {}
    for item in items:
        cantidades[item.producto_id] = cantidades.get(item.producto_id, 0) + item.cantidad

    pedido = Pedido(
        cliente_id=cliente_id,
        estado=estado,
        metodo_pago=metodo_pago,
        estado_pago=estado_pago,
        referencia_pago=referencia_pago,
        nombre_cliente=nombre_cliente,
        correo_cliente=correo_cliente,
        telefono=telefono,
        direccion=direccion,
        ciudad=ciudad,
        departamento=departamento,
        stock_descontado=descontar_stock,
    )
    subtotal = 0
    for producto_id, cantidad in cantidades.items():
        producto = buscar(db, Producto, producto_id, "Producto")
        if producto.estado != "Activo":
            raise HTTPException(status_code=400, detail=f"'{producto.nombre}' no está disponible")
        if producto.cantidad < cantidad:
            if producto.cantidad == 0:
                raise HTTPException(status_code=409, detail=f"'{producto.nombre}' está agotado")
            raise HTTPException(
                status_code=409,
                detail=f"Solo quedan {producto.cantidad} unidades de '{producto.nombre}'",
            )
        subtotal += producto.precio * cantidad
        pedido.items.append(PedidoItem(
            producto_id=producto.id,
            nombre=producto.nombre,
            precio=producto.precio,
            cantidad=cantidad,
        ))

    if monto_confirmado is not None and monto_confirmado != subtotal:
        raise HTTPException(
            status_code=422,
            detail=f"El valor debe coincidir con el total calculado por el servidor: {subtotal}.",
        )

    if descontar_stock:
        for producto_id, cantidad in cantidades.items():
            resultado = db.execute(
                update(Producto)
                .where(
                    Producto.id == producto_id,
                    Producto.estado == "Activo",
                    Producto.cantidad >= cantidad,
                )
                .values(cantidad=Producto.cantidad - cantidad)
            )
            if resultado.rowcount != 1:
                raise HTTPException(
                    status_code=409,
                    detail="El inventario cambió mientras se procesaba el pedido. Actualiza el catálogo e inténtalo de nuevo.",
                )

    pedido.total = subtotal
    db.add(pedido)
    db.flush()
    return pedido


def _restaurar_stock_pedido(db: Session, pedido: Pedido):
    if not pedido.stock_descontado:
        return
    for item in pedido.items:
        if item.producto_id is not None:
            db.execute(
                update(Producto)
                .where(Producto.id == item.producto_id)
                .values(cantidad=Producto.cantidad + item.cantidad)
            )
    pedido.stock_descontado = False


def _reservar_stock_pedido(db: Session, pedido: Pedido) -> bool:
    reservados = []
    for item in pedido.items:
        if item.producto_id is None:
            continue
        resultado = db.execute(
            update(Producto)
            .where(
                Producto.id == item.producto_id,
                Producto.estado == "Activo",
                Producto.cantidad >= item.cantidad,
            )
            .values(cantidad=Producto.cantidad - item.cantidad)
        )
        if resultado.rowcount != 1:
            for producto_id, cantidad in reservados:
                db.execute(
                    update(Producto)
                    .where(Producto.id == producto_id)
                    .values(cantidad=Producto.cantidad + cantidad)
                )
            return False
        reservados.append((item.producto_id, item.cantidad))
    pedido.stock_descontado = True
    return True


def _actualizar_pedido_mercadopago(db: Session, pedido: Pedido, order: dict):
    order_id = str(order.get("id", ""))
    if not order_id or order_id != pedido.referencia_pago:
        raise HTTPException(status_code=409, detail="La referencia de pago no coincide con el pedido.")
    if str(order.get("external_reference", "")) != str(pedido.id):
        raise HTTPException(status_code=409, detail="Mercado Pago devolvió una referencia de pedido inválida.")
    if (order.get("currency") or order.get("currency_id")) != "COP":
        raise HTTPException(status_code=409, detail="La moneda del pago no coincide con pesos colombianos.")

    try:
        total = Decimal(str(order["total_amount"]))
        total_pagado = Decimal(str(order.get("total_paid_amount", "0")))
    except (KeyError, InvalidOperation, TypeError) as error:
        raise HTTPException(status_code=502, detail="Mercado Pago devolvió importes inválidos.") from error
    if not total.is_finite() or not total_pagado.is_finite() or total != Decimal(pedido.total):
        raise HTTPException(status_code=409, detail="El total del pago no coincide con el pedido.")

    estado = order.get("status")
    detalle = order.get("status_detail")
    if estado == "processed":
        if detalle == "partially_refunded":
            pedido.estado_pago = "Reembolso parcial"
        elif total_pagado != total:
            raise HTTPException(status_code=409, detail="Mercado Pago aún no confirma el pago completo.")
        else:
            pedido.estado_pago = "Aprobado"

        if detalle == "partially_refunded":
            return
        if not pedido.stock_descontado and not _reservar_stock_pedido(db, pedido):
            pedido.estado_pago = "Aprobado - revisar inventario"
            pedido.estado = "Pendiente"
            logger.error("Pago aprobado con stock insuficiente para el pedido %s.", pedido.id)
            return
        pedido.estado = "Realizado"
    elif estado in ("canceled", "failed"):
        pedido.estado_pago = "Vencido" if detalle == "expired" else "Rechazado"
        pedido.estado = "Cancelado"
        _restaurar_stock_pedido(db, pedido)
    elif estado == "refunded":
        if pedido.estado != "Realizado":
            _restaurar_stock_pedido(db, pedido)
        pedido.estado_pago = "Reembolsado"
        pedido.estado = "Cancelado"
    elif estado == "charged_back":
        pedido.estado_pago = "Contracargo"
        pedido.estado = "Cancelado"
    elif pedido.estado_pago not in ("Aprobado", "Reembolso parcial", "Reembolsado", "Contracargo"):
        pedido.estado_pago = "Pendiente"
        pedido.estado = "Pendiente"


def es_consulta_catalogo_completo(pregunta: str) -> bool:
    texto = unicodedata.normalize("NFKD", pregunta.casefold())
    texto = "".join(caracter for caracter in texto if not unicodedata.combining(caracter))
    return "producto" in texto and any(
        termino in texto for termino in ("cuant", "disponib", "catalogo", "lista")
    )


def cargar_catalogo_inicial():
    with Session(engine) as db:
        if db.scalar(select(Producto.id).limit(1)) is not None:
            return
        db.add_all([
            Producto(nombre="Laptop ProBook X15", categoria="Laptops",
                     descripcion="Intel Core i7, 16GB RAM, 1TB SSD", precio=4200000),
            Producto(nombre="PC Escritorio Titan Tower", categoria="Escritorio",
                     descripcion="Ryzen 9, RTX 4070, 32GB RAM", precio=6800000),
            Producto(nombre="Teclado Mecánico KeyChron K2", categoria="Accesorios",
                     descripcion="Switch Brown, Bluetooth / USB-C", precio=380000),
            Producto(nombre="Mouse Logitech MX Master 3S", categoria="Accesorios",
                     descripcion="8000 DPI, silencioso y recargable", precio=450000),
            Producto(nombre="Laptop Gamer Nitro V16", categoria="Laptops",
                     descripcion="Core i9, RTX 4060, 165Hz", precio=5400000),
            Producto(nombre="PC All-in-One Studio 27", categoria="Escritorio",
                     descripcion="Pantalla 27 pulgadas 4K, Core i5, 16GB RAM",
                     precio=3900000, estado="Inactivo"),
        ])
        db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    migrar_desde_usuarios(engine)
    migrar_inventario(engine)
    cargar_catalogo_inicial()
    yield


app = FastAPI(title="API TechCore", lifespan=lifespan)

cors_origins = {
    "https://techcore-frontend.onrender.com",
    *(origin.strip() for origin in os.getenv("CORS_ORIGINS", "").split(",") if origin.strip()),
}

app.add_middleware(  
    CORSMiddleware,
    allow_origins=sorted(cors_origins),
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["*"],
    allow_headers=["*"],
)


def usuario_autenticado(authorization: str = Header(default=""), db: Session = Depends(get_db)) -> Persona:
    esquema, _, token = authorization.partition(" ")
    if esquema.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Inicia sesión para continuar")
    ahora = int(time.time())
    sesion = db.scalar(select(SesionAutenticacion).where(
        SesionAutenticacion.token_hash == hashlib.sha256(token.encode()).hexdigest(),
        SesionAutenticacion.expires_at > ahora,
    ))
    if sesion is None:
        raise HTTPException(status_code=401, detail="La sesión no es válida o ha vencido")
    modelo = MODELOS.get(sesion.rol)
    persona = db.get(modelo, sesion.usuario_id) if modelo else None
    if persona is None or persona.estado != "Activo":
        raise HTTPException(status_code=401, detail="Sesión no válida")
    return persona


def solo(*roles: str):
    """Deja pasar únicamente a los roles indicados."""
    def verificar(usuario: Persona = Depends(usuario_autenticado)) -> Persona:
        if usuario.rol not in roles:
            raise HTTPException(status_code=403, detail="No tienes permiso para esta acción")
        return usuario
    return verificar


def buscar(db: Session, modelo, id: int, nombre: str):
    objeto = db.get(modelo, id)
    if objeto is None:
        raise HTTPException(status_code=404, detail=f"{nombre} no encontrado")
    return objeto



@app.post("/registro", response_model=UsuarioOut, status_code=201)
def registrar(data: RegistroIn, db: Session = Depends(get_db)):
    if buscar_por_correo(db, data.correo.lower()):
        raise HTTPException(status_code=400, detail="El correo ya está registrado")
    if data.rol != "Cliente" and not codigo_valido(data.rol, data.codigo):
        raise HTTPException(status_code=403, detail=f"El código de {data.rol.lower()} no es correcto")
    persona = MODELOS[data.rol](nombre=data.nombre, apellido=data.apellido, correo=data.correo.lower(),
                                password_hash=crear_hash(data.password))

    db.execute(delete(CuentaEliminada).where(CuentaEliminada.correo == data.correo.lower()))
    db.add(persona)
    db.commit()
    db.refresh(persona)
    return persona


@app.post("/login", response_model=LoginOut)
def login(data: LoginIn, db: Session = Depends(get_db)):
    usuario = buscar_por_correo(db, data.correo.lower())
    if usuario is None:
        eliminada = db.scalar(select(CuentaEliminada).where(CuentaEliminada.correo == data.correo.lower()))
        if eliminada is not None:
            raise HTTPException(status_code=404, detail=MENSAJE_ELIMINADA)
    if usuario is None or not verificar_password(data.password, usuario.password_hash):
        raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")
    if usuario.estado != "Activo":
        raise HTTPException(status_code=403, detail="Usuario inactivo")
    token = secrets.token_urlsafe(32)
    db.execute(delete(SesionAutenticacion).where(SesionAutenticacion.expires_at <= int(time.time())))
    db.add(SesionAutenticacion(
        token_hash=hashlib.sha256(token.encode()).hexdigest(),
        rol=usuario.rol,
        usuario_id=usuario.id,
        expires_at=int(time.time()) + 60 * 60 * 24 * 7,
    ))
    db.commit()
    usuario.token = token
    return usuario


@app.get("/sesion", response_model=UsuarioOut)
def ver_sesion(usuario: Persona = Depends(usuario_autenticado)):
    return usuario


@app.put("/perfil", response_model=UsuarioOut)
def actualizar_perfil(data: PerfilIn, db: Session = Depends(get_db),
    usuario: Persona = Depends(usuario_autenticado)):
    usuario.nombre = data.nombre.strip()
    usuario.apellido = data.apellido.strip()

    db.commit()
    db.refresh(usuario)

    return usuario


@app.put("/perfil/password")
def cambiar_password(data: PasswordIn, db: Session = Depends(get_db),
    usuario: Persona = Depends(usuario_autenticado)):
    if not verificar_password(data.actual, usuario.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña actual no es correcta")
    usuario.password_hash = crear_hash(data.nueva)
    db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.correo == usuario.correo,
            PasswordResetToken.used_at.is_(None),
        )
        .values(used_at=int(time.time()))
    )

    db.commit()

    return {"message": "Contraseña actualizada correctamente"}


@app.post("/password/solicitar-recuperacion")
def solicitar_recuperacion(data: PasswordResetRequestIn, db: Session = Depends(get_db)):
    if not os.getenv("SMTP_USER") or not os.getenv("SMTP_PASSWORD"):
        raise HTTPException(
            status_code=503,
            detail="No se encontraron SMTP_USER y SMTP_PASSWORD. Revisa backend/.env y reinicia el backend.",
        )

    correo = data.correo.lower()
    usuario = buscar_por_correo(db, correo)
    if usuario is None:
        return {"message": MENSAJE_RECUPERACION}

    ahora = int(time.time())
    solicitud_reciente = db.scalar(
        select(PasswordResetToken.id).where(
            PasswordResetToken.correo == correo,
            PasswordResetToken.created_at > ahora - 60,
        )
    )
    if solicitud_reciente is not None:
        return {"message": MENSAJE_RECUPERACION}

    db.execute(
        delete(PasswordResetToken).where(PasswordResetToken.expires_at <= ahora - 60 * 60)
    )
    db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.correo == correo,
            PasswordResetToken.used_at.is_(None),
        )
        .values(used_at=ahora)
    )
    token = secrets.token_urlsafe(32)
    registro = PasswordResetToken(
        correo=correo,
        token_hash=hashlib.sha256(token.encode()).hexdigest(),
        expires_at=ahora + 30 * 60,
        created_at=ahora,
    )
    db.add(registro)
    db.commit()

    try:
        enviar_correo_recuperacion(correo, token)
    except (OSError, RuntimeError, smtplib.SMTPException) as error:
        logger.error("No se pudo enviar el correo de recuperación (%s).", type(error).__name__)
        registro.used_at = int(time.time())
        db.commit()

    return {"message": MENSAJE_RECUPERACION}


@app.post("/password/restablecer")
def restablecer_password(data: PasswordResetIn, db: Session = Depends(get_db)):
    ahora = int(time.time())
    token_hash = hashlib.sha256(data.token.encode()).hexdigest()
    registro = db.scalar(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.expires_at > ahora,
            PasswordResetToken.used_at.is_(None),
        )
    )
    if registro is None:
        raise HTTPException(status_code=400, detail="El enlace no es válido o ha vencido.")

    usuario = buscar_por_correo(db, registro.correo)
    if usuario is None:
        raise HTTPException(status_code=400, detail="El enlace no es válido o ha vencido.")

    actualizado = db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.id == registro.id,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > ahora,
        )
        .values(used_at=ahora)
    )
    if actualizado.rowcount != 1:
        raise HTTPException(status_code=400, detail="El enlace no es válido o ha vencido.")

    db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.correo == registro.correo,
            PasswordResetToken.used_at.is_(None),
        )
        .values(used_at=ahora)
    )
    usuario.password_hash = crear_hash(data.nueva)
    db.commit()
    return {"message": "Contraseña actualizada correctamente."}


@app.get("/productos", response_model=list[ProductoOut])
def ver_productos(categoria: str | None = None, solo_activos: bool = False,
                  db: Session = Depends(get_db)):
    consulta = select(Producto)
    if categoria:
        consulta = consulta.where(Producto.categoria.ilike(categoria.strip()))
    if solo_activos: 
        consulta = consulta.where(Producto.estado == "Activo")
    return db.scalars(consulta.order_by(Producto.id)).all()


@app.get("/productos/{producto_id}", response_model=ProductoOut)
def ver_producto(producto_id: int, db: Session = Depends(get_db)):
    return buscar(db, Producto, producto_id, "Producto")


@app.post("/productos", response_model=ProductoOut, status_code=201)
def crear_producto(data: ProductoIn, db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador"))):
    producto = Producto(**data.model_dump(), estado="Activo")

    db.add(producto)
    db.commit()
    db.refresh(producto)

    return producto


@app.put("/productos/{producto_id}", response_model=ProductoOut)
def actualizar_producto(producto_id: int, data: ProductoIn, db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador"))):
    producto = buscar(db, Producto, producto_id, "Producto")
    for campo, valor in data.model_dump().items():
        setattr(producto, campo, valor)

    db.commit()
    db.refresh(producto)

    return producto


@app.patch("/productos/{producto_id}/estado", response_model=ProductoOut)
def cambiar_estado_producto(producto_id: int, data: EstadoIn, db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador", "Empleado"))):
    producto = buscar(db, Producto, producto_id, "Producto")
    producto.estado = data.estado

    db.commit()
    db.refresh(producto)

    return producto


@app.delete("/productos/{producto_id}")
def borrar_producto(producto_id: int, db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador"))):

    db.delete(buscar(db, Producto, producto_id, "Producto"))
    db.commit()

    return {"message": "Producto borrado exitosamente"}



@app.get("/usuarios", response_model=list[UsuarioOut])
def ver_clientes(db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador", "Empleado"))):
    return db.scalars(select(Cliente).order_by(Cliente.id)).all()


@app.get("/usuarios/empleados", response_model=list[UsuarioOut])
def ver_empleados(db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador"))):
    return db.scalars(select(Empleado).order_by(Empleado.id)).all()


@app.get("/usuarios/todos", response_model=list[UsuarioOut])
def ver_todos_usuarios(db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador"))):
    usuarios = []
    for modelo in MODELOS.values():
        usuarios.extend(db.scalars(select(modelo).order_by(modelo.id)).all())
    return usuarios


@app.post("/usuarios/personal", response_model=UsuarioOut, status_code=201)
def crear_personal(data: PersonalIn, db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador"))):

    if buscar_por_correo(db, data.correo.lower()):
        raise HTTPException(status_code=400, detail="El correo ya está registrado")
    persona = MODELOS[data.rol](nombre=data.nombre, apellido=data.apellido, correo=data.correo.lower(),
        password_hash=crear_hash(data.password))

    db.add(persona)
    db.commit()
    db.refresh(persona)

    return persona


@app.patch("/usuarios/{rol}/{usuario_id}/rol", response_model=UsuarioOut)
def cambiar_rol_usuario(rol: Literal["Cliente", "Administrador", "Empleado"], usuario_id: int,
    data: RolIn, db: Session = Depends(get_db),
    administrador: Persona = Depends(solo("Administrador"))):
    persona = buscar(db, MODELOS[rol], usuario_id, rol)
    if persona.correo == administrador.correo:
        raise HTTPException(status_code=400, detail="No puedes cambiar tu propio rol")
    if rol == data.rol:
        return persona

    modelo_destino = MODELOS[data.rol]
    if db.scalar(select(modelo_destino.id).where(modelo_destino.correo == persona.correo)) is not None:
        raise HTTPException(status_code=409, detail="Ya existe una cuenta con ese correo y rol")

    if rol == "Administrador" and data.rol != "Administrador":
        otro_administrador = db.scalar(select(Administrador.id).where(
            Administrador.id != persona.id,
            Administrador.estado == "Activo",
        ).limit(1))
        if otro_administrador is None:
            raise HTTPException(status_code=409, detail="Debe permanecer al menos un administrador activo")

    if rol == "Cliente":
        pedidos = db.scalars(select(Pedido).where(Pedido.cliente_id == persona.id)).all()
        for pedido in pedidos:
            if not pedido.correo_cliente:
                pedido.correo_cliente = persona.correo
            if not pedido.nombre_cliente:
                pedido.nombre_cliente = f"{persona.nombre} {persona.apellido}"
            pedido.cliente_id = None

    nueva_persona = modelo_destino(
        nombre=persona.nombre,
        apellido=persona.apellido,
        correo=persona.correo,
        password_hash=persona.password_hash,
        estado=persona.estado,
    )
    db.add(nueva_persona)
    db.flush()

    if data.rol == "Cliente":
        db.execute(update(Pedido).where(
            Pedido.cliente_id.is_(None),
            Pedido.correo_cliente == persona.correo,
        ).values(cliente_id=nueva_persona.id))

    db.execute(delete(SesionAutenticacion).where(
        SesionAutenticacion.rol == rol,
        SesionAutenticacion.usuario_id == persona.id,
    ))
    db.delete(persona)
    db.commit()
    db.refresh(nueva_persona)
    return nueva_persona


@app.patch("/usuarios/{rol}/{usuario_id}/estado", response_model=UsuarioOut)
def cambiar_estado_usuario(rol: Literal["Cliente", "Administrador", "Empleado"], usuario_id: int,
    data: EstadoIn, db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador"))):
    persona = buscar(db, MODELOS[rol], usuario_id, rol)
    persona.estado = data.estado

    db.commit()
    db.refresh(persona)

    return persona


@app.delete("/usuarios/{rol}/{usuario_id}")
def borrar_usuario(rol: Literal["Cliente", "Empleado"], usuario_id: int, db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador"))):
    persona = buscar(db, MODELOS[rol], usuario_id, rol)
    if rol == "Cliente":
        for pedido in db.scalars(select(Pedido).where(Pedido.cliente_id == persona.id)).all():
            if pedido.metodo_pago == "Mercado Pago":
                pedido.cliente_id = None
                continue
            _restaurar_stock_pedido(db, pedido)
            db.delete(pedido)
    db.add(CuentaEliminada(rol=rol, usuario_id=persona.id, correo=persona.correo))
    db.delete(persona)
    db.commit()

    return {"message": "Usuario eliminado correctamente"}


@app.post("/pedidos/mercadopago", response_model=MercadoPagoCheckoutOut, status_code=201)
def crear_pedido_mercadopago(data: CheckoutIn, db: Session = Depends(get_db),
                             cliente: Persona = Depends(usuario_autenticado)):
    if cliente.rol != "Cliente":
        raise HTTPException(status_code=403, detail="Solo los clientes pueden realizar pedidos")
    try:
        obtener_access_token_mercadopago()
    except MercadoPagoError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=str(error),
        ) from error
    if not os.getenv("MERCADOPAGO_WEBHOOK_SECRET", "").strip():
        raise HTTPException(
            status_code=503,
            detail="El pago está deshabilitado. Configura MERCADOPAGO_WEBHOOK_SECRET en el backend.",
        )

    pedido = _crear_pedido_con_stock(
        db,
        cliente.id,
        data.items,
        estado="Pendiente",
        metodo_pago="Mercado Pago",
        estado_pago="Pendiente",
        referencia_pago="",
        nombre_cliente=data.nombre_cliente.strip(),
        correo_cliente=str(data.correo_cliente),
        telefono=data.telefono.strip(),
        direccion=data.direccion.strip(),
        ciudad=data.ciudad.strip(),
        departamento=data.departamento.strip(),
        descontar_stock=True,
    )

    db.commit()
    db.refresh(pedido)
    frontend_url = os.getenv("FRONTEND_URL", "https://techcore-frontend.onrender.com").rstrip("/")
    try:
        mercado_pago_order = create_checkout_order(pedido, frontend_url)
    except MercadoPagoError as error:
        _restaurar_stock_pedido(db, pedido)
        pedido.estado = "Cancelado"
        pedido.estado_pago = "Error"
        db.commit()
        raise HTTPException(
            status_code=error.status_code if error.status_code == 503 else 502,
            detail=str(error),
        ) from error

    mercado_pago_id = str(mercado_pago_order.get("id", ""))
    checkout_url = mercado_pago_order.get("checkout_url")
    try:
        response_total = Decimal(str(mercado_pago_order["total_amount"]))
    except (KeyError, InvalidOperation, TypeError) as error:
        response_total = None

    if (
        not mercado_pago_id
        or not isinstance(checkout_url, str)
        or not checkout_url.startswith("https://")
        or str(mercado_pago_order.get("external_reference", "")) != str(pedido.id)
        or response_total != Decimal(pedido.total)
        or mercado_pago_order.get("currency") != "COP"
    ):
        if mercado_pago_id:
            try:
                cancelar_order_mercadopago(mercado_pago_id)
            except MercadoPagoError:
                logger.exception("No se pudo cancelar una order de Mercado Pago con respuesta inválida.")
        _restaurar_stock_pedido(db, pedido)
        pedido.estado = "Cancelado"
        pedido.estado_pago = "Error"
        db.commit()
        raise HTTPException(status_code=502, detail="Mercado Pago devolvió datos de pago inválidos.")

    pedido.referencia_pago = mercado_pago_id
    db.commit()
    return MercadoPagoCheckoutOut(pedido_id=pedido.id, checkout_url=checkout_url)


@app.post("/webhooks/mercadopago")
def recibir_webhook_mercadopago(request: Request, db: Session = Depends(get_db)):
    webhook_secret = os.getenv("MERCADOPAGO_WEBHOOK_SECRET", "").strip()
    if not webhook_secret:
        raise HTTPException(status_code=503, detail="El webhook de Mercado Pago no está configurado.")

    data_id = request.query_params.get("data.id")
    if not verify_webhook_signature(
        request.headers.get("x-signature"),
        request.headers.get("x-request-id"),
        data_id,
        webhook_secret,
    ):
        raise HTTPException(status_code=401, detail="Firma de notificación inválida.")

    if request.query_params.get("type") != "order":
        return {"received": True}

    try:
        mercado_pago_order = obtener_order_mercadopago(data_id)
    except MercadoPagoError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    try:
        pedido_id = int(mercado_pago_order.get("external_reference", ""))
    except (TypeError, ValueError):
        logger.warning("Notificación de Mercado Pago sin referencia local válida.")
        return {"received": True}

    pedido = db.get(Pedido, pedido_id)
    if pedido is None:
        logger.warning("Notificación recibida para pedido local inexistente: %s.", pedido_id)
        return {"received": True}

    _actualizar_pedido_mercadopago(db, pedido, mercado_pago_order)
    db.commit()
    return {"received": True}


@app.post("/chatbot", response_model=ChatOut)
async def consultar_chatbot(data: ChatIn, db: Session = Depends(get_db),
                            cliente: Persona = Depends(usuario_autenticado)):
    if cliente.rol != "Cliente":
        raise HTTPException(status_code=403, detail="El asistente está disponible solo para clientes")

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="El asistente no está configurado. Agrega GEMINI_API_KEY en backend/.env.",
        )

    productos = db.scalars(
        select(Producto).where(Producto.estado == "Activo").order_by(Producto.nombre)
    ).all()
    catalogo = [
        {
            "nombre": producto.nombre,
            "categoria": producto.categoria,
            "precio_COP": producto.precio,
            "caracteristicas": producto.descripcion,
        }
        for producto in productos
    ]

    pedidos = db.scalars(
        select(Pedido)
        .where(Pedido.cliente_id == cliente.id)
        .order_by(Pedido.id.desc())
        .limit(5)
    ).all()
    historial_pedidos = [
        {"numero": pedido.id, "fecha": str(pedido.fecha), "estado": pedido.estado}
        for pedido in pedidos
    ]

    instrucciones = (
        "Eres el asistente virtual de TechCore, una tienda colombiana de tecnología. "
        "Responde siempre en español, con amabilidad, claridad y respuestas fáciles de entender. "
        "Si el cliente escribe varias preguntas en un mismo mensaje, responde TODAS y enuméralas "
        "o sepáralas en apartados para que ninguna quede sin contestar. "
        "Ayuda con productos, características, precios y pedidos. "
        "Usa únicamente el catálogo y los datos entregados para afirmar precios, disponibilidad "
        "y estados de pedidos. No inventes existencias físicas, garantías, envíos ni políticas. "
        "Si no tienes un dato, explica que no aparece en la información disponible. "
        "Los pedidos que puedes consultar son exclusivamente los del cliente autenticado. "
        "Evita repetir saludos y no ignores ninguna parte de la pregunta."
    )

    contenidos = []
    for mensaje in data.history[-10:]:
        contenido = mensaje.content.strip()
        if contenido:
            contenidos.append({
                "role": "model" if mensaje.role == "assistant" else "user",
                "parts": [{"text": contenido[:1000]}],
            })
    contenidos.append({"role": "user", "parts": [{"text": data.message.strip()}]})

    modelo = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent"
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(45.0, connect=8.0)) as client:
            response = await client.post(
                url,
                headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                json={
                    "systemInstruction": {
                        "parts": [{"text": (
                            f"{instrucciones}\n\n"
                            f"Catálogo activo de TechCore: {catalogo}\n"
                            f"Últimos pedidos del cliente autenticado: {historial_pedidos}"
                        )}]
                    },
                    "contents": contenidos,
                    "generationConfig": {
                        "temperature": 0.4,
                        "maxOutputTokens": 700,
                    },
                },
            )
        response.raise_for_status()
    except httpx.TimeoutException as error:
        logger.warning("Gemini excedió el tiempo de respuesta.")
        raise HTTPException(
            status_code=504,
            detail="El asistente está tardando más de lo normal. Espera un momento e intenta nuevamente.",
        ) from error
    except httpx.HTTPStatusError as error:
        status = error.response.status_code
        try:
            detalle = error.response.json().get("error", {})
        except ValueError:
            detalle = {}
        logger.error(
            "Gemini respondió con estado %s: %s",
            status,
            str(detalle.get("message", "sin detalle"))[:300],
        )
        if status in (400, 401, 403):
            raise HTTPException(
                status_code=503,
                detail="La clave de Gemini no es válida o no tiene permisos. Revisa GEMINI_API_KEY en backend/.env.",
            ) from error
        if status == 429:
            raise HTTPException(
                status_code=503,
                detail="Gemini alcanzó el límite de solicitudes de tu cuenta. Espera un momento o revisa los límites de Google AI Studio.",
            ) from error
        if status >= 500:
            raise HTTPException(
                status_code=503,
                detail="Gemini presenta una falla temporal. Intenta nuevamente en unos segundos.",
            ) from error
        raise HTTPException(
            status_code=502,
            detail="No fue posible procesar la pregunta. Revisa la configuración del asistente.",
        ) from error
    except httpx.RequestError as error:
        logger.error("No se pudo conectar con Gemini: %s", type(error).__name__)
        raise HTTPException(
            status_code=502,
            detail="No se pudo conectar con Gemini. Verifica tu conexión e inténtalo de nuevo.",
        ) from error

    try:
        contenido = response.json()
        candidatos = contenido.get("candidates", [])
        partes = candidatos[0].get("content", {}).get("parts", []) if candidatos else []
        respuesta = "\n".join(
            parte.get("text", "") for parte in partes if parte.get("text")
        ).strip()
        motivo_bloqueo = candidatos[0].get("finishReason") if candidatos else None
    except (ValueError, AttributeError, IndexError, TypeError) as error:
        logger.error("Gemini devolvió una respuesta con formato no válido.")
        raise HTTPException(
            status_code=502,
            detail="Gemini devolvió una respuesta no válida. Intenta nuevamente.",
        ) from error

    if not respuesta:
        logger.warning("Gemini no devolvió texto. Motivo: %s", motivo_bloqueo)
        raise HTTPException(
            status_code=502,
            detail="Gemini no generó una respuesta para ese mensaje. Intenta formularlo de otra manera.",
        )
    return ChatOut(reply=respuesta)


@app.get("/pedidos", response_model=list[PedidoOut])
def ver_pedidos(cliente_id: int | None = None, db: Session = Depends(get_db),
    usuario: Persona = Depends(usuario_autenticado)):
    consulta = select(Pedido)
    if usuario.rol == "Cliente":
        consulta = consulta.where(Pedido.cliente_id == usuario.id)
    elif cliente_id:
        consulta = consulta.where(Pedido.cliente_id == cliente_id)
    return db.scalars(consulta.order_by(Pedido.id.desc())).all()


@app.get("/pedidos/{pedido_id}", response_model=PedidoOut)
def ver_pedido(pedido_id: int, db: Session = Depends(get_db),
               usuario: Persona = Depends(usuario_autenticado)):
    pedido = buscar(db, Pedido, pedido_id, "Pedido")
    if usuario.rol == "Cliente" and pedido.cliente_id != usuario.id:
        raise HTTPException(status_code=403, detail="No tienes permiso para consultar este pedido")
    return pedido


@app.delete("/pedidos/{pedido_id}")
def eliminar_pedido(pedido_id: int, db: Session = Depends(get_db),
                    usuario: Persona = Depends(usuario_autenticado)):
    pedido = buscar(db, Pedido, pedido_id, "Pedido")
    if usuario.rol == "Cliente":
        if pedido.cliente_id != usuario.id:
            raise HTTPException(status_code=403, detail="No tienes permiso para cancelar este pedido")
    elif usuario.rol != "Administrador":
        raise HTTPException(status_code=403, detail="No tienes permiso para eliminar pedidos")

    pedido_estaba_pendiente = pedido.estado == "Pendiente" or pedido.estado_pago == "Pendiente"
    if pedido.metodo_pago == "Mercado Pago":
        estados_pagados = ("Aprobado", "Aprobado - revisar inventario", "Reembolso parcial", "Reembolsado", "Contracargo")
        if pedido.estado_pago in estados_pagados:
            raise HTTPException(
                status_code=409,
                detail="No se puede eliminar un pedido pagado. Gestiona reembolsos desde Mercado Pago.",
            )
        if pedido.estado_pago == "Pendiente":
            if not pedido.referencia_pago:
                raise HTTPException(status_code=409, detail="El pedido no tiene una referencia de Mercado Pago cancelable.")
            try:
                cancelar_order_mercadopago(pedido.referencia_pago)
            except MercadoPagoError as error:
                if error.status_code != 409:
                    raise HTTPException(status_code=502, detail=str(error)) from error
            try:
                mercado_pago_order = obtener_order_mercadopago(pedido.referencia_pago)
            except MercadoPagoError as error:
                raise HTTPException(status_code=502, detail=str(error)) from error
            if mercado_pago_order.get("status") not in ("canceled", "failed"):
                _actualizar_pedido_mercadopago(db, pedido, mercado_pago_order)
                db.commit()
                raise HTTPException(
                    status_code=409,
                    detail="Mercado Pago ya está procesando el pago y no permite cancelarlo.",
                )
            _actualizar_pedido_mercadopago(db, pedido, mercado_pago_order)
            db.commit()

    if pedido_estaba_pendiente:
        _restaurar_stock_pedido(db, pedido)
        pedido.estado = "Cancelado"
        db.commit()
        db.refresh(pedido)
        return {
            "message": "Pedido cancelado; se conserva en el historial porque estaba pendiente.",
            "pedido": PedidoOut.model_validate(pedido).model_dump(mode="json"),
        }

    _restaurar_stock_pedido(db, pedido)
    db.delete(pedido)
    db.commit()
    return {"message": "Pedido eliminado"}


@app.patch("/pedidos/{pedido_id}/estado", response_model=PedidoOut)
def cambiar_estado_pedido(pedido_id: int, data: EstadoPedidoIn, db: Session = Depends(get_db),
    _: Persona = Depends(solo("Administrador", "Empleado"))):
    pedido = buscar(db, Pedido, pedido_id, "Pedido")
    if (
        pedido.metodo_pago == "Mercado Pago"
        and pedido.estado_pago == "Pendiente"
        and data.estado == "Cancelado"
    ):
        raise HTTPException(
            status_code=409,
            detail="Cancela el pago desde la acción de Mercado Pago para liberar la reserva correctamente.",
        )
    if (
        pedido.metodo_pago == "Mercado Pago"
        and pedido.estado_pago in (
            "Aprobado",
            "Aprobado - revisar inventario",
            "Reembolso parcial",
            "Reembolsado",
            "Contracargo",
        )
        and data.estado == "Cancelado"
    ):
        raise HTTPException(
            status_code=409,
            detail="No se puede cancelar un pedido pagado sin gestionar primero el reembolso en Mercado Pago.",
        )
    if pedido.estado_pago in (
        "Pendiente",
        "Rechazado",
        "Rechazado (simulado)",
        "Vencido",
        "Error",
        "Aprobado - revisar inventario",
        "Reembolsado",
        "Contracargo",
    ) and data.estado not in ("Pendiente", "Cancelado"):
        raise HTTPException(
            status_code=409,
            detail="No se puede procesar el pedido hasta confirmar el pago.",
        )
    if data.estado == "Cancelado" and pedido.estado != "Cancelado":
        _restaurar_stock_pedido(db, pedido)
        pedido.stock_descontado = False
    pedido.estado = data.estado

    db.commit()
    db.refresh(pedido)

    return pedido


@app.post("/contacto", status_code=201)
def enviar_mensaje(data: MensajeIn, db: Session = Depends(get_db)):

    db.add(Mensaje(**data.model_dump()))
    db.commit()
    
    return {"message": "Mensaje enviado correctamente"}