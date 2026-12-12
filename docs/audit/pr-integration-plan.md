# Plan de integración de PR

Al inicio de la auditoría `origin/main` estaba en `c1fbcc8`. El PR #15 era el último integrado. Todos los siguientes PR estaban abiertos y GitHub los veía limpios frente a su propia base. Eso no prueba que sean compatibles de dos en dos.

| PR | Base y contenido | Dependencia o solapamiento | Decisión |
| --- | --- | --- | --- |
| #16 | main · cédula HMAC | `013_customer_identity.sql`, caja, suite de clientes y verificador | Integrar solo con política de cédulas ficticias para jurado y conservar la búsqueda confirmada al resolver caja. |
| #17 | main · catálogo inicial | Alternativa de #20 con misma `013_catalog_publish.sql` | Unificar en #20. Evitar dos importaciones sobre la misma base. |
| #18 | main · constructor SVG mejorado | Alternativa de #22; comparte preview y controles | Elegir junto al responsable visual; no apilar ambas alternativas. |
| #19 | main · navegación personal, inventario de consulta y formatos | Base de #23 | Integrar el panel antes de retargetear #23. |
| #20 | main · catálogo corregido | Incorporado por merge en #23 | Integrar primero en main o conservar su ancestro cuando se integre la cadena de #23; conservar un único origen. |
| #21 | main · auditoría, privacidad y verificador | Solapa seguimiento y verificador con la cadena posterior | Mantener su proyección de seguimiento y combinarlas con las nuevas comprobaciones de migraciones. Resolver explícitamente al integrar. |
| #22 | main · constructor foto | Alternativa de #18 y base de #24 | Aislar de la entrega funcional hasta validar el preview. |
| #23 | #19 · administración de productos/inventario más #20 | `014_admin_catalog_inventory.sql` y APIs admin | Base de esta rama. Integrar catálogo y navegación; después validar el recorrido desde Vercel. |
| #24 | #22 · recuperación de composición fotográfica | Sigue abierto; trabajo visual paralelo | Depende de #22. Revisar con la persona responsable de UX. |

Integración propuesta: privacidad #21 y navegación #19, catálogo #20, retarget de #23 y revisión funcional. #16 puede entrar antes o después de #20 si se conservan los dos nombres de migración y se validan ambos órdenes. Seleccionar un constructor con la persona responsable de UX, independiente de la cadena administrativa. Los PR se fusionan por decisión del mantenedor después de validar conflictos y CI en una base de demo.

Las dos migraciones 013 afectan tablas distintas y se registran por nombre completo. La auditoría anterior comprobó ambas direcciones y Turso remoto con ambas aplicadas. La 014 depende del esquema de inventario previo y distingue mínimos de entradas. Al incorporar #16, volver a ejecutar la validación de esquema y seed con las tres extensiones activas y conservar los nombres ya registrados.

## Conflictos reproducidos en una simulación sin tocar ramas

- #16 + #23: `package.json` y `scripts/verify-migrations.mjs`. Caja se combinó en esa simulación; volver a verificar su flujo de cédula e idempotencia.
- #17 + #20: el importador, su SQL/prueba y dos capturas compartidas. Elegir #20 como único conjunto de catálogo.
- #18 + #22: CSS del constructor, preview y controles. Revisar junto a #24 como familia visual independiente.
- #21 + #23: único conflicto detectado en `scripts/verify-migrations.mjs`. Conservar la comprobación de 013 y 014 de #23 y la verificación en memoria de #21. El cambio de privacidad de seguimiento se integra aparte en el árbol resultante.

Con un entorno efímero se aplicaron 001–012, ambas 013 en los dos órdenes y 014. Cada orden produjo 15 migraciones, admitió repetir el seed y devolvió cero violaciones de claves foráneas y cero saldos negativos.
