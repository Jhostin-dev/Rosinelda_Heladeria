# Auditoría de recursos — Catálogo oficial de La Rosinelda

> Fecha: 2026-12-11 · Rama: `feat/official-product-catalog`
> Fuente inspeccionada: `C:\Users\jhost\Downloads\Hakathoon Heladeria`

## 1. Resumen ejecutivo

La carpeta contiene material de marca de **La Rosinelda** (heladería, cafetería y frutería de Ibarra, Ecuador, abierta desde 1988): dos PDF de branding (idénticos), una tipografía comercial, fotos de portada/perfil, banners de enlaces, 21 artes fotográficos, 20 carpetas de fotografías de producto y 23 videos.

**Hallazgo principal:** el documento de branding **no incluye catálogo ni precios**. Los nombres de los productos provienen de los nombres de carpetas y de los videos. Por tanto, **ningún precio está confirmado**: los productos se importan visibles pero **no comprables** (precio pendiente de validación).

## 2. Identidad de marca (PDF de branding)

Fuente: `DOCUMENTO BRANDING ROSINELDA ORIGINAL con mockups.pdf` (1 página, creado en Illustrator, idéntico a su copia "Copia de …").

| Dato | Valor oficial |
| --- | --- |
| Razón social | Heladería / Cafetería y Frutería Rosinelda |
| Ciudad | Ibarra – Ecuador |
| Fundación | 1988 |
| Promesa | 100 % naturales, ingredientes frescos, preparación artesanal con frutas escogidas |

**Colores oficiales (5):**

| Hex | Uso |
| --- | --- |
| `#6BC4E8` | Celeste |
| `#E81F76` | Rosa |
| `#F32735` | Rojo |
| `#F5CE3E` | Amarillo |
| `#2B5597` | Azul |

**Tipografía oficial:** *Harrington* (display/decorativa) y *Myriad Pro* (texto).

> ⚠️ **Nota de licencia tipográfica:** `Fonts/MyriadPro-Bold.otf` es una fuente comercial. **No** se incorpora al repositorio ni se sirve en la web. El sitio ya sustituye Myriad Pro por **Open Sans Variable** (`@fontsource-variable/open-sans`), que es la decisión correcta. La fuente Harrington tampoco se embebe; si el cliente exige la marca decorativa, debe aportar una licencia web explícita.

> ℹ️ La aplicación actual (`app/globals.css`) usa una paleta derivada (marrón/beige/rojo) de 7 variables. **La identidad oficial del PDF define 5 colores distintos.** No se altera la paleta existente en esta rama (afecta a toda la aplicación); se deja registrado como tarea de alineación de marca pendiente.

## 3. Inventario completo

### 3.1 Documentos y tipografía

| Ruta relativa | Tipo | Tamaño | Notas |
| --- | --- | --- | --- |
| `DOCUMENTO BRANDING ROSINELDA ORIGINAL con mockups.pdf` | PDF | 15 123 994 B | 1 página, branding |
| `Copia de DOCUMENTO BRANDING ROSINELDA ORIGINAL con mockups.pdf` | PDF | 15 123 994 B | **Duplicado exacto** del anterior |
| `Fonts/MyriadPro-Bold.otf` | OTF | 97 124 B | Comercial, no publicar |

### 3.2 Fotos de portada y perfil

| Ruta relativa | Resolución | Tamaño | Finalidad |
| --- | --- | --- | --- |
| `Copia de foto perfil y portada ROSINELDA-04.png` | 3417×1300 | 3 696 334 B | Portada |
| `Copia de foto portada ROSINELDA v2.0-07.jpg` | 3417×1300 | 2 425 130 B | Portada |
| `Copia de foto perfil y portada ROSINELDA_Mesa de trabajo 1 copia 3.jpg` | 750×750 | 214 518 B | Perfil |
| `Copia de foto perfil y portada ROSINELDA_Mesa de trabajo 1.png` | 750×750 | 48 589 B | Perfil |

### 3.3 Banners (carpeta `Links`)

| Ruta relativa | Resolución | Tamaño | Finalidad |
| --- | --- | --- | --- |
| `Links/PRODUCTOS-03.png` | 3417×1300 | 3 121 007 B | Banner de productos |
| `Links/FRUTAS ALTA-03.png` | 3417×1300 | 317 632 B | Banner frutas |
| `Links/FRUTAS DESENFOCADAS-03.png` | 3417×1300 | 290 561 B | Banner frutas desenfocado |

### 3.4 Artes fotográficos

Carpeta `FOTOS DE PRODUCTO/ARTES FOTOGRÁFICOS/` — 21 archivos JPG de **4500×5625 px** (proporción vertical), 8,7–19,2 MB cada uno (`ARTES Rosinelda 1ra parte-01..12`, `ARTES Rosinelda 2da parte-01..09`). Finalidad: piezas gráficas/promocionales para redes y cartelería, **no** fotografías individuales de catálogo. No se usan como foto de producto.

### 3.5 Fotografías de producto

Carpeta `FOTOS DE PRODUCTO/fotografias exportadas/` — 20 carpetas, una por producto. Todas las fotos reales son **6000×3368 px** (proporción horizontal), 1,1–6,2 MB.

| # | Carpeta | Archivo(s) | Producto identificado |
| --- | --- | --- | --- |
| 01 | `01 copa rosinelda` | `P1145962.jpg` | Copa Rosinelda |
| 02 | `02 copa tropical` | `P1146080.jpg`, `P1146082.jpg` | Copa Tropical (2 tomas) |
| 03 | `03 copa amor` | `P1146094.jpg` | Copa Amor |
| 04 | `04 copa mix` | `P1146137.jpg` | Copa Mix |
| 05 | `05 copa payaso` | `P1146156.jpg` | Copa Payaso |
| 06 | `06 banana split` | `P1145977.jpg`, `P1145990.jpg` | Banana Split (2 tomas) |
| 07 | `07 fresas con crema` | `P1146045.jpg` | Fresas con crema |
| 08 | `08 duraznos con crema` | `P1146166.jpg` (y `P1146166(1).jpg` **duplicado**) | Duraznos con crema |
| 09 | `09 ensalada de frutas` | `P1144718.jpg` | Ensalada de frutas |
| 10 | `10 copa frisky` | `P1145865.jpg` | Copa Frisky |
| 11 | `11 Frozen de sabores` | `P1144761.jpg` | Frozen de sabores |
| 12 | `12 Granizados de sabores` | `P1146120 Granizados de sabores.jpg` | Granizados de sabores |
| 13 | `13 Granizado natural` | `P1146110 Granizados de sabores.jpg` ⚠️ | Granizado natural |
| 14 | `14 Helados de palo` | `P1144726.jpg`, `P1144734.jpg` | Helados de palo (2 tomas) |
| 15 | `15 sanduches` | `P1144827.jpg`, `P1144837.jpg` | Sanduches (2 tomas) |
| 16 | `16 crepes` | `P1146006.jpg` | Crepes |
| 17 | `17 waffles` | `P1145909.jpg` | Waffles |
| 18 | `18 desayuno` | `P1160659.jpg` | Desayuno |
| 19 | `19 afogato` | `P1144877.jpg` | Afogato |
| 20 | `20 late frio` | `P1144848.jpg` | Late frío |

> ⚠️ En la carpeta **13** el nombre de archivo dice «Granizados de sabores» (plural) cuando la carpeta es «Granizado natural». Posible copia errónea del nombre del 12. Se usa la carpeta como fuente de verdad y se marca para revisión.

### 3.6 Videos

Carpeta `VIDEO PRODUCTOS/` — 23 MP4.

| Grupo | Archivo | Duración |
| --- | --- | --- |
| Horizontal (completo) | `video producto completo final 1.mp4` | 84,0 s |
| Vertical (completo) | `video productos vertical.mp4` | 84,1 s |
| Individuales | 21 videos, uno por producto | 3,9–5,4 s cada uno |

Los videos individuales cubren los 20 productos fotografiados **más** `mocaccino.mp4` (producto **sin fotografía** en la carpeta). Nombres con erratas detectadas: `ensalda de frutas` (→ ensalada), `granizado de sabares` (→ sabores), `fresas con crema ` (espacio final).

## 4. Productos identificados (21)

| ID propuesto | Nombre comercial | Categoría | Foto oficial |
| --- | --- | --- | --- |
| `copa-rosinelda` | Copa Rosinelda | Copas | 01 |
| `copa-tropical` | Copa Tropical | Copas | 02 |
| `copa-amor` | Copa Amor | Copas | 03 |
| `copa-mix` | Copa Mix | Copas | 04 |
| `copa-payaso` | Copa Payaso | Copas | 05 |
| `copa-frisky` | Copa Frisky | Copas | 10 |
| `banana-split` | Banana Split | Especialidades | 06 |
| `fresas-con-crema` | Fresas con crema | Especialidades | 07 |
| `duraznos-con-crema` | Duraznos con crema | Especialidades | 08 |
| `ensalada-de-frutas` | Ensalada de frutas | Especialidades | 09 |
| `frozen-de-sabores` | Frozen de sabores | Frozen y Granizados | 11 |
| `granizados-de-sabores` | Granizados de sabores | Frozen y Granizados | 12 |
| `granizado-natural` | Granizado natural | Frozen y Granizados | 13 |
| `helados-de-palo` | Helados de palo | Helados | 14 |
| `sanduches` | Sanduches | Helados | 15 |
| `crepes` | Crepes | Crepes y Waffles | 16 |
| `waffles` | Waffles | Crepes y Waffles | 17 |
| `desayuno` | Desayuno | Desayunos | 18 |
| `afogato` | Afogato | Café | 19 |
| `late-frio` | Late frío | Café | 20 |
| `mocaccino` | Mocaccino | Café | — (sin foto) |

## 5. Datos confiables vs. datos faltantes

**Confiables (respaldados por archivos):**

- Nombre comercial de 21 productos (nombres de carpeta/video).
- Fotografía oficial de 20 productos (21.º sin foto).
- Colores, tipografía y promesa de marca (PDF).
- Agrupación en categorías derivada de los propios nombres.

**Faltantes / pendientes de validación con el cliente:**

- ❌ **Precios**: no aparecen en ningún documento ni archivo.
- ❌ **Recetas e ingredientes por producto**: no documentados (solo se puede inferir lo que el nombre declara, p. ej. «Fresas con crema»).
- ❌ **Descripciones largas y sabores** de las copas sin ingrediente en el nombre (Copa Tropical, Copa Amor, Copa Mix, Copa Payaso, Copa Frisky).
- ⚠️ **Ortografía exacta** de nombres («Afogato» vs «Affogato», «Late frío» vs «Latte frío», «Sanduches» vs «Sánduches»).
- ⚠️ Foto del 13 (nombre de archivo incoherente).
- ⚠️ Fotografía de «Mocaccino».

## 6. Duplicados y anomalías

- Los dos PDF de branding son **idénticos** (hash coincidente).
- `08 duraznos con crema/P1146166(1).jpg` es **duplicado byte a byte** de `P1146166.jpg`.
- Los archivos `._*` (4096 B) son metadatos de macOS (AppleDouble); **no son imágenes** y se ignoran.
- No se detectaron archivos dañados entre las imágenes JPG/PNG (todos abren y reportan dimensiones válidas).

## 7. Limitaciones del proceso de auditoría

- El modelo de este agente **no admite entrada de imagen**, por lo que la identificación visual detallada de sabores/ingredientes por foto quedó limitada a la evidencia textual (nombres de archivo/carpeta y PDF).
- Se intentó OCR (Windows OCR y `rapidocr`) sin éxito en este entorno; no se extrajo texto embebido de los banners ni de los artes.
- **Consecuencia operativa:** los productos se publican visibles pero con `purchasable = 0` y precio `0` (pendiente). No se inventan precios, recetas ni ingredientes.
