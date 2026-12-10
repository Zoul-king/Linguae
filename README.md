# Linguae

Lecturas guiadas en inglés por nivel CEFR (A1–C2), con diccionario local, lista personal de palabras, texto propio (incluido PDF) y lectura en voz alta. Todo el contenido y toda la lógica viven en el navegador: no se necesita servidor ni base de datos en la nube.

**Versión: 0.0.1 (base).**

## Stack tecnológico

- **Next.js 16 con React 19 y TypeScript** (App Router)
- **Tailwind CSS** y componentes con el estilo de **shadcn/ui** (button, card, badge, input, label, select, textarea; sin Radix UI)
- **Dexie (IndexedDB)** para la lista personal de palabras en el navegador
- **pdf.js** (`pdfjs-dist`) para extraer texto de PDF dentro del navegador
- **Web Speech API** (`speechSynthesis`) para la lectura en voz alta
- Contenido en **archivos JSON** dentro del repositorio (`content/`)
- **Vercel** para hospedar gratis (sin configuración extra)

Supabase no hace falta en esta versión: el contenido es fijo y la lista personal vive en el navegador. Se añadirá cuando llegue el login.

## Diseño

La interfaz usa una **paleta de colores mexicana**, definida como variables CSS en `app/globals.css` y expuesta en `tailwind.config.ts`:

- **Negro obsidiana**: texto en modo claro y fondo en modo oscuro.
- **Azul talavera**: color principal (botones, enlaces, estados activos).
- **Verde nopal**: color secundario para superficies y estados suaves.
- **Cempasúchil**: resaltado de la palabra que se lee en voz alta y acentos cálidos.
- **Rosa mexicano, azul maya y dorado de maíz**: acentos decorativos.
- **Papel amate**: fondo del modo claro.

El modo claro y el oscuro comparten la misma paleta; el cambio vive en `components/theme-provider.tsx` y se guarda en `localStorage`.

Los componentes base (`button`, `card`, `input`, `select`, etc.) siguen el estilo de shadcn/ui pero usan elementos nativos, sin Radix UI.

## Requisitos funcionales (v0.0.1)

- [x] Menú con niveles CEFR (A1 a C2), gramática/vocabulario, tema de lectura y tiempo verbal. Las opciones disponibles se derivan del contenido real: solo se ofrecen combinaciones que existen.
- [x] Lecturas precargadas para cada combinación disponible.
- [x] Palabras clave resaltadas en la lectura, con una lista por bloque: sinónimo visible y significado en español oculto hasta tocarlo.
- [x] Al tocar una palabra: sinónimo, definición, oración traducida con la palabra en inglés y opción para ver la palabra en español.
- [x] Cualquier palabra se puede tocar. Si no está en el catálogo, se busca su definición (dictionaryapi.dev) y su traducción (MyMemory). Solo se envía la palabra, nunca el texto.
- [x] Ajustes de lectura («Aa»): tipografía sans o serif y fondo papel, sepia u oscuro.
- [x] Guardar palabras en una lista personal, con su oración de origen y la fecha.
- [x] Página aparte (`/lista`) para revisar la lista personal, con aviso de que vive solo en este navegador.
- [x] Texto propio, pegado o en PDF (`/texto-propio`), que se lee directamente. Sin ajuste de nivel y sin traducción con hueco (no hay IA que la genere).
- [x] Lectura en voz alta con pausa, reanudar y velocidad. Si el navegador no tiene una voz en inglés, la app lo avisa.
- [x] Subrayado de texto: selecciona un trozo y pulsa «Subrayar».
- [x] Burbuja al tocar cualquier palabra: traducción al español censurada hasta tocarla, sinónimo y guardado.
- [x] Modo claro y oscuro.
- [x] Interfaz en español de México.

## Cómo funciona

1. El usuario elige nivel, tipo (gramática/vocabulario), tema y tiempo verbal.
2. La interfaz busca en los archivos JSON (`content/readings.json`) la lectura que coincide y la muestra.
3. Cada palabra clave trae ya su sinónimo, su definición y su traducción con hueco: tocarla no necesita red.
4. Al guardar una palabra, Dexie la escribe en el navegador (`content` no se modifica).
5. Para un PDF o texto propio, pdf.js extrae el texto localmente. Al tocar una palabra, se muestra el sinónimo y la definición si existen en `content/dictionary.json`, y si no, un mensaje claro de que esa palabra no está en el catálogo.
6. La voz usa `speechSynthesis` con una voz en-US. El resaltado palabra por palabra durante la lectura depende del evento `onboundary`, cuyo soporte varía: **prueba en Chrome, Safari y Firefox antes de prometerlo**. La lectura en voz alta funciona en los tres; el resaltado sincronizado puede no verse en algunos.

## Contenido

Todo el contenido (`content/readings.json`, `content/dictionary.json`) es original y está bajo **licencia CC BY 4.0**. Si importas un diccionario o una lista de palabras de terceros, revisa primero su licencia.

Escribir el contenido es el trabajo principal. Esta versión arranca con pocas lecturas (una por combinación disponible) y se amplía después editando `content/readings.json`.

### Formato de una lectura

```json
{
  "id": "a1-gram-vida-diaria-presente",
  "level": "A1",
  "category": "gramatica",
  "topic": "Vida diaria",
  "tense": "Presente simple",
  "title": "My Day at Home",
  "text": "…",
  "keywords": [
    {
      "word": "kitchen",
      "synonym": "cooking room",
      "definition": "The room in a house where people cook food.",
      "translation": "Ana prepara el desayuno en la kitchen cada mañana.",
      "spanish": "cocina"
    }
  ]
}
```

### Lista de verificación de contenido

Antes de subir cambios al contenido, corre:

```bash
npm install
npm run validate
```

Otros comandos útiles:

```bash
npm run lint        # ESLint (reglas de Next y de React)
npm run typecheck   # TypeScript sin compilar
npm run build       # build de producción
```

El script (`scripts/validate-content.mjs`) comprueba que:

- cada palabra clave aparece en el texto de su lectura;
- los sinónimos son distintos de la palabra (deben ser más simples);
- la traducción con hueco contiene la palabra en inglés y tiene sentido;
- no faltan campos ni hay ids o combinaciones duplicadas;
- cada palabra clave también existe en el diccionario local.

## Desarrollo

```bash
npm install
npm run dev
```

Abre <http://localhost:3000>.

## Despliegue en Vercel

1. Sube este repositorio a GitHub.
2. En <https://vercel.com/new> importa el repositorio.
3. Deja la configuración por defecto (Next.js se detecta solo) y haz clic en **Deploy**.

No hay variables de entorno ni base de datos en esta versión.

## Advertencias conocidas (diseñadas así)


- La búsqueda de palabras que no están en el catálogo usa dictionaryapi.dev y MyMemory, dos servicios externos sin cuenta. Si no hay conexión o el servicio falla, la app lo indica y sigue funcionando con el catálogo local.

- La lista personal se pierde si el usuario cambia de equipo o borra los datos del navegador. La página `/lista` lo advierte claramente.
- El texto propio no se ajusta al nivel del usuario y puede ser difícil para alumnos de niveles bajos. La página `/texto-propio` lo dice claramente.
- El texto de un PDF escaneado (imagen) no se puede extraer: pdf.js no hace reconocimiento óptico de caracteres.

## Hoja de ruta

- v0.0.2+: más lecturas por combinación, más entradas en el diccionario.
- Futuro: inicio de sesión con **Supabase** para sincronizar la lista personal, y generación de traducciones con hueco con IA.
