from sqlalchemy import MetaData, inspect, text
from sqlalchemy.schema import CreateTable

ROLES = (("Cliente", "clientes"), ("Administrador", "administradores"), ("Empleado", "empleados"))


def migrar_desde_usuarios(engine):
    """Pasa las cuentas de la tabla antigua `usuarios` a clientes, administradores y empleados.

    Se ejecuta una sola vez: al terminar, `usuarios` se renombra a `usuarios_respaldo`
    (no se borra nada). Las tablas por rol quedan solo con su propio id.
    """
    tablas = set(inspect(engine).get_table_names())
    if "usuarios" not in tablas:
        return False
    postgres = engine.dialect.name == "postgresql"

    with engine.begin() as con:
        for rol, tabla in ROLES:
            columnas = {c["name"] for c in inspect(con).get_columns(tabla)}
            if "password_hash" not in columnas:
                con.execute(text(f"ALTER TABLE {tabla} ADD COLUMN password_hash VARCHAR(255)"))
            con.execute(text(
                f"UPDATE {tabla} SET password_hash = "
                f"(SELECT u.password_hash FROM usuarios u WHERE u.correo = {tabla}.correo) "
                f"WHERE password_hash IS NULL"))
            if "usuario_id" in columnas:
                con.execute(text(f"ALTER TABLE {tabla} DROP COLUMN usuario_id"))
            con.execute(text(
                f"INSERT INTO {tabla} (nombre, apellido, correo, password_hash, estado) "
                f"SELECT u.nombre, u.apellido, u.correo, u.password_hash, u.estado FROM usuarios u "
                f"WHERE u.rol = :rol AND NOT EXISTS (SELECT 1 FROM {tabla} x WHERE x.correo = u.correo) "
                f"ORDER BY u.id"), {"rol": rol})
            if postgres:
                con.execute(text(f"ALTER TABLE {tabla} ALTER COLUMN password_hash SET NOT NULL"))

        if "pedidos" in tablas:
            columnas = {c["name"] for c in inspect(con).get_columns("pedidos")}
            if "usuario_id" in columnas and "cliente_id" not in columnas:
                con.execute(text("ALTER TABLE pedidos ADD COLUMN cliente_id INTEGER"))
                con.execute(text(
                    "UPDATE pedidos SET cliente_id = (SELECT c.id FROM clientes c "
                    "JOIN usuarios u ON u.correo = c.correo WHERE u.id = pedidos.usuario_id)"))
                con.execute(text("ALTER TABLE pedidos DROP COLUMN usuario_id"))
                if postgres:
                    con.execute(text(
                        "ALTER TABLE pedidos ADD CONSTRAINT pedidos_cliente_id_fkey "
                        "FOREIGN KEY (cliente_id) REFERENCES clientes (id)"))

        if "usuarios_respaldo" not in tablas:
            con.execute(text("ALTER TABLE usuarios RENAME TO usuarios_respaldo"))
    return True


def migrar_inventario(engine):
    """Agrega datos de inventario/checkout y normaliza campos nulos de pedidos antiguos."""
    tablas = set(inspect(engine).get_table_names())
    with engine.begin() as con:
        if "productos" in tablas:
            columnas = {c["name"] for c in inspect(con).get_columns("productos")}
            if "cantidad" not in columnas:
                con.execute(text(
                    "ALTER TABLE productos ADD COLUMN cantidad INTEGER NOT NULL DEFAULT 0"
                ))
        if "pedido_items" in tablas:
            columnas = {c["name"] for c in inspect(con).get_columns("pedido_items")}
            if "producto_id" not in columnas:
                con.execute(text("ALTER TABLE pedido_items ADD COLUMN producto_id INTEGER"))
        if "pedidos" in tablas:
            columnas = {c["name"] for c in inspect(con).get_columns("pedidos")}
            nuevas_columnas = {
                "total": "INTEGER NOT NULL DEFAULT 0",
                "metodo_pago": "VARCHAR(20) NOT NULL DEFAULT ''",
                "estado_pago": "VARCHAR(30) NOT NULL DEFAULT 'No aplica'",
                "referencia_pago": "VARCHAR(80)",
                "nombre_cliente": "VARCHAR(120) NOT NULL DEFAULT ''",
                "correo_cliente": "VARCHAR(100) NOT NULL DEFAULT ''",
                "telefono": "VARCHAR(30) NOT NULL DEFAULT ''",
                "direccion": "VARCHAR(200) NOT NULL DEFAULT ''",
                "ciudad": "VARCHAR(80) NOT NULL DEFAULT ''",
                "departamento": "VARCHAR(80) NOT NULL DEFAULT ''",
                "stock_descontado": "BOOLEAN NOT NULL DEFAULT FALSE",
            }
            for nombre, tipo in nuevas_columnas.items():
                if nombre not in columnas:
                    con.execute(text(f"ALTER TABLE pedidos ADD COLUMN {nombre} {tipo}"))
            con.execute(text(
                "UPDATE pedidos SET "
                "telefono = COALESCE(telefono, ''), "
                "direccion = COALESCE(direccion, ''), "
                "ciudad = COALESCE(ciudad, ''), "
                "departamento = COALESCE(departamento, '') "
                "WHERE telefono IS NULL OR direccion IS NULL "
                "OR ciudad IS NULL OR departamento IS NULL"
            ))
    migrar_cliente_id_nullable(engine)


def migrar_cliente_id_nullable(engine):
    columnas = inspect(engine).get_columns("pedidos")
    cliente_id = next((columna for columna in columnas if columna["name"] == "cliente_id"), None)
    if cliente_id is None or cliente_id["nullable"]:
        return

    if engine.dialect.name == "postgresql":
        with engine.begin() as con:
            con.execute(text("ALTER TABLE pedidos ALTER COLUMN cliente_id DROP NOT NULL"))
        return
    if engine.dialect.name == "mysql":
        with engine.begin() as con:
            con.execute(text("ALTER TABLE pedidos MODIFY cliente_id INTEGER NULL"))
        return
    if engine.dialect.name != "sqlite":
        raise RuntimeError(f"No se puede migrar cliente_id para la base de datos {engine.dialect.name}")

    from usuarios.models.models import Pedido

    tabla_nueva = Pedido.__table__.to_metadata(MetaData(), name="pedidos_nuevo")
    create_table = str(CreateTable(tabla_nueva).compile(dialect=engine.dialect))
    nombres_columnas = ", ".join(f'"{columna.name}"' for columna in Pedido.__table__.columns)
    conexion = engine.raw_connection()
    cursor = conexion.cursor()
    try:
        cursor.execute("PRAGMA foreign_keys=OFF")
        cursor.execute("BEGIN")
        cursor.execute(create_table)
        cursor.execute(
            f'INSERT INTO "pedidos_nuevo" ({nombres_columnas}) '
            f' SELECT {nombres_columnas} FROM "pedidos"'
        )
        cursor.execute('DROP TABLE "pedidos"')
        cursor.execute('ALTER TABLE "pedidos_nuevo" RENAME TO "pedidos"')
        if cursor.execute("PRAGMA foreign_key_check").fetchone() is not None:
            raise RuntimeError("La migración de pedidos produjo referencias inválidas")
        conexion.commit()
    except Exception:
        conexion.rollback()
        raise
    finally:
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()
        conexion.close()
