from datetime import date
from typing import ClassVar

from sqlalchemy import Boolean, Date, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


class PerfilMixin:
    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(60))
    apellido: Mapped[str] = mapped_column(String(60))
    correo: Mapped[str] = mapped_column(String(100), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    estado: Mapped[str] = mapped_column(String(10), default="Activo")


class Cliente(PerfilMixin, Base):
    __tablename__ = "clientes"
    rol: ClassVar[str] = "Cliente"


class Administrador(PerfilMixin, Base):
    __tablename__ = "administradores"
    rol: ClassVar[str] = "Administrador"


class Empleado(PerfilMixin, Base):
    __tablename__ = "empleados"
    rol: ClassVar[str] = "Empleado"


class Producto(Base):
    __tablename__ = "productos"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(100))
    categoria: Mapped[str] = mapped_column(String(20))
    descripcion: Mapped[str] = mapped_column(Text, default="")
    precio: Mapped[int] = mapped_column(Integer)
    cantidad: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    estado: Mapped[str] = mapped_column(String(10), default="Activo")
    imagen: Mapped[str] = mapped_column(Text, default="")  


class Pedido(Base):
    __tablename__ = "pedidos"

    id: Mapped[int] = mapped_column(primary_key=True)
    cliente_id: Mapped[int | None] = mapped_column(ForeignKey("clientes.id"), nullable=True)
    fecha: Mapped[date] = mapped_column(Date, default=date.today)
    estado: Mapped[str] = mapped_column(String(20), default="Realizado")
    total: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    metodo_pago: Mapped[str] = mapped_column(String(20), default="", server_default="")
    estado_pago: Mapped[str] = mapped_column(String(30), default="No aplica", server_default="No aplica")
    referencia_pago: Mapped[str | None] = mapped_column(String(80), nullable=True)
    nombre_cliente: Mapped[str] = mapped_column(String(120), default="", server_default="")
    correo_cliente: Mapped[str] = mapped_column(String(100), default="", server_default="")
    telefono: Mapped[str] = mapped_column(String(30), default="", server_default="")
    direccion: Mapped[str] = mapped_column(String(200), default="", server_default="")
    ciudad: Mapped[str] = mapped_column(String(80), default="", server_default="")
    departamento: Mapped[str] = mapped_column(String(80), default="", server_default="")
    stock_descontado: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    items: Mapped[list["PedidoItem"]] = relationship(cascade="all, delete-orphan")


class PedidoItem(Base):
    __tablename__ = "pedido_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    pedido_id: Mapped[int] = mapped_column(ForeignKey("pedidos.id", ondelete="CASCADE"))
    producto_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    nombre: Mapped[str] = mapped_column(String(100))
    precio: Mapped[int] = mapped_column(Integer)
    cantidad: Mapped[int] = mapped_column(Integer)


class Mensaje(Base):  
    __tablename__ = "mensajes"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(60))
    correo: Mapped[str] = mapped_column(String(100))
    mensaje: Mapped[str] = mapped_column(Text)
    fecha: Mapped[date] = mapped_column(Date, default=date.today)


class CuentaEliminada(Base):
    __tablename__ = "cuentas_eliminadas"

    id: Mapped[int] = mapped_column(primary_key=True)
    rol: Mapped[str] = mapped_column(String(20))
    usuario_id: Mapped[int] = mapped_column(Integer)
    correo: Mapped[str] = mapped_column(String(100))
    fecha: Mapped[date] = mapped_column(Date, default=date.today)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    correo: Mapped[str] = mapped_column(String(100), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[int] = mapped_column(Integer)
    used_at: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[int] = mapped_column(Integer)


class SesionAutenticacion(Base):
    __tablename__ = "sesiones_autenticacion"

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    rol: Mapped[str] = mapped_column(String(20))
    usuario_id: Mapped[int] = mapped_column(Integer)
    expires_at: Mapped[int] = mapped_column(Integer)
