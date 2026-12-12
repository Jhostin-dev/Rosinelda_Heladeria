# Identificación en caja y cuentas de demostración

Solicitamos la cédula para localizar la membresía en compras presenciales. El servidor guarda un HMAC para coincidencia exacta y unicidad. El número original no se conserva. El dato sigue siendo personal. El cálculo del dígito verificador comprueba el formato y no acredita identidad ni titularidad.

La consulta por cédula usa un POST privado. Requiere sesión de personal y acceso al local. La bitácora conserva usuario, sucursal y fecha, sin el identificador consultado. El límite es de 20 búsquedas por empleado cada diez minutos. Para el piloto propone una retención de siete días para la bitácora y su purga programada antes de producción. Conserva el HMAC durante la vinculación al club y elimínalo al retirar esa vinculación cuando corresponda. Define una base de legitimación, plazos y canal de derechos antes de habilitar datos reales. Cambiar el secreto exige recapturar las cédulas, porque no se conserva el original.

El formulario devuelve un mensaje común para cuentas duplicadas. El resultado del registro todavía puede revelar disponibilidad por diferencia entre éxito y conflicto. Antes de admitir datos reales conviene verificar el correo y desacoplar la respuesta pública del resultado de vinculación.

## Preview

Configura en privado PREVIEW_TURSO_DATABASE_URL, PREVIEW_TURSO_AUTH_TOKEN y PREVIEW_DB_CONFIRM=rosinelda-preview. Usa una base distinta de la operativa. Ejecuta el script preview-db.mjs con --seed --demo y después npm.cmd run demo:accounts -- --demo. Define CUSTOMER_IDENTITY_SECRET aleatorio de al menos 32 caracteres, DEMO_CUSTOMER_PASSWORD, DEMO_CUSTOMER_IDENTITY sintética de provincia 00, y dos códigos de personal distintos de al menos 16 caracteres para POS_ADMIN_CODE y POS_CASHIER_CODE. Usa estos mismos códigos y secreto en el servidor de Preview, con DEMO_IDENTITIES=1 exclusivamente para datos ficticios. El cliente inicia sesión con club@example.invalid y su contraseña privada. Administración y caja usan los códigos privados y las asignaciones del seed existente.

Las cuentas previas siguen ingresando con su correo y contraseña y pueden asociar la cédula desde Mi cuenta. El cajero confirma la membresía encontrada antes de cobrar. El flujo de canje conserva su solicitud independiente.

[Normativa de la SPDP](https://www.spdp.gob.ec/docs/proteccion-de-datos-personales/general/normativa/) · [Ley Orgánica de Protección de Datos Personales](https://www.gob.ec/sites/default/files/regulations/2022-08/Ley-Org%C3%A1nica-Protecci%C3%B3n-Datos-Personales.pdf)
