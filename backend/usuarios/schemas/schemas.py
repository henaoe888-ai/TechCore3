"""Schemas: validan lo que entra y lo que sale de la API."""
from datetime import date
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Categoria = Literal["Laptops", "Escritorio", "Accesorios"]
Estado = Literal["Activo", "Inactivo"]
EstadoPedido = Literal["Pendiente", "Realizado", "En proceso", "Entrega", "Cancelado"]


def _validar_password_segura(value: str) -> str:
    requisitos = (
        any(char.isupper() for char in value),
        any(char.islower() for char in value),
        any(char.isdigit() for char in value),
        any(not char.isascii() or not char.isalnum() for char in value),
    )
    if not all(requisitos):
        raise ValueError("La contraseña debe incluir mayúscula, minúscula, número y carácter especial.")
    return value


class RegistroIn(BaseModel):
    nombre: str = Field(min_length=2, max_length=60)
    apellido: str = Field(min_length=2, max_length=60)
    correo: EmailStr
    password: str = Field(min_length=10, max_length=45)
    rol: Literal["Cliente", "Administrador", "Empleado"] = "Cliente"
    codigo: str | None = Field(default=None, max_length=30)


class PersonalIn(BaseModel):  
    nombre: str = Field(min_length=2, max_length=60)
    apellido: str = Field(min_length=2, max_length=60)
    correo: EmailStr
    password: str = Field(min_length=10, max_length=45)
    rol: Literal["Administrador", "Empleado"]


class LoginIn(BaseModel):
    correo: EmailStr
    password: str = Field(min_length=6)


class UsuarioOut(BaseModel):  
    id: int
    nombre: str
    apellido: str
    correo: str
    rol: str
    estado: str
    model_config = ConfigDict(from_attributes=True)


class LoginOut(UsuarioOut):
    token: str


class ProductoIn(BaseModel):
    nombre: str = Field(min_length=2, max_length=100)
    categoria: Categoria
    descripcion: str = ""
    precio: int = Field(gt=0)
    cantidad: int = Field(default=0, ge=0)
    imagen: str = ""


class ProductoOut(ProductoIn):
    id: int
    estado: str
    model_config = ConfigDict(from_attributes=True)


class EstadoIn(BaseModel):
    estado: Estado


class RolIn(BaseModel):
    rol: Literal["Cliente", "Administrador", "Empleado"]


class EstadoPedidoIn(BaseModel):
    estado: EstadoPedido


class ItemIn(BaseModel):
    producto_id: int
    cantidad: int = Field(gt=0, le=100)


class PedidoIn(BaseModel):
    items: list[ItemIn] = Field(min_length=1)


class CheckoutIn(BaseModel):
    nombre_cliente: str = Field(min_length=2, max_length=120)
    correo_cliente: EmailStr
    telefono: str = Field(min_length=7, max_length=30)
    direccion: str = Field(min_length=5, max_length=200)
    ciudad: str = Field(min_length=2, max_length=80)
    departamento: str = Field(min_length=2, max_length=80)
    items: list[ItemIn] = Field(min_length=1)

    @field_validator("items")
    @classmethod
    def validar_cantidad_total(cls, value: list[ItemIn]) -> list[ItemIn]:
        if sum(item.cantidad for item in value) > 100:
            raise ValueError("Cada pedido permite un máximo de 100 unidades en total.")
        return value

    @field_validator("nombre_cliente", "telefono", "direccion", "ciudad", "departamento")
    @classmethod
    def limpiar_datos_checkout(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Este dato es obligatorio.")
        return value

    @field_validator("telefono")
    @classmethod
    def validar_telefono_checkout(cls, value: str) -> str:
        digitos = re.sub(r"\D", "", value)
        if not re.fullmatch(r"[0-9+(). -]+", value) or not 7 <= len(digitos) <= 15:
            raise ValueError("Ingresa un teléfono válido de 7 a 15 dígitos.")
        return value


class MercadoPagoCheckoutOut(BaseModel):
    pedido_id: int
    checkout_url: str

class ChatMessageIn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1000)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    history: list[ChatMessageIn] = Field(default_factory=list, max_length=10)


class ChatOut(BaseModel):
    reply: str


class ItemOut(BaseModel):
    nombre: str
    precio: int
    cantidad: int
    model_config = ConfigDict(from_attributes=True)


class PedidoOut(BaseModel):
    id: int
    cliente_id: int | None = None
    fecha: date
    estado: str
    total: int
    metodo_pago: str
    estado_pago: str
    referencia_pago: str | None
    nombre_cliente: str
    correo_cliente: str
    telefono: str
    direccion: str
    ciudad: str
    departamento: str
    items: list[ItemOut]
    model_config = ConfigDict(from_attributes=True)


class MensajeIn(BaseModel):
    nombre: str = Field(min_length=2, max_length=60)
    correo: EmailStr
    mensaje: str = Field(min_length=5)


class PerfilIn(BaseModel):
    nombre: str = Field(min_length=2, max_length=60)
    apellido: str = Field(min_length=2, max_length=60)


class PasswordIn(BaseModel):
    actual: str = Field(min_length=6)
    nueva: str = Field(min_length=10, max_length=45)

    @field_validator("nueva")
    @classmethod
    def validar_password_segura(cls, value: str) -> str:
        return _validar_password_segura(value)


class PasswordResetRequestIn(BaseModel):
    correo: EmailStr


class PasswordResetIn(BaseModel):
    token: str = Field(min_length=32, max_length=128)
    nueva: str = Field(min_length=10, max_length=45)

    @field_validator("nueva")
    @classmethod
    def validar_password_segura(cls, value: str) -> str:
        return _validar_password_segura(value)
