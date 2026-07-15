# FoliosPDF

Aplicación web para preparar y generar folios de impresión en documentos PDF de tiro y retiro. Está pensada para reemplazar tareas repetitivas de composición manual y procesar lotes extensos desde el navegador.

> Estado: proyecto funcional en desarrollo. Las pruebas de producción deben realizarse con los archivos y parámetros correspondientes a cada trabajo de imprenta.

## Demostración

![Demostración del flujo de FoliosPDF](docs/assets/foliospdf-workflow-demo.gif)

![Espacio de trabajo de FoliosPDF](docs/assets/foliospdf-workspace.png)

La interfaz reúne la carga de archivos, la configuración de tiro y retiro, el control de tipografías y la preparación de la salida en una única vista de trabajo.

## Problema que resuelve

Foliar lotes de PDFs desde aplicaciones de diseño puede requerir trabajo manual, configuraciones repetidas y control adicional entre tiro y retiro. FoliosPDF centraliza la carga de archivos, el diseño visual del folio y la generación por bloques en una única interfaz.

## Funciones principales

- Carga un PDF base de tiro y retiro para su previsualización.
- Importa folios desde archivos Excel o CSV.
- Permite posicionar, dimensionar, rotar, alinear y colorear el folio de manera visual.
- Configura tiro y retiro de forma independiente.
- Mantiene el folio como texto vectorial al generar el PDF.
- Permite incrustar fuentes `.ttf` y `.otf`.
- Agrega textos fijos independientes para cada lado del documento.
- Genera una prueba previa y permite navegar entre los folios cargados.
- Procesa y descarga el resultado en bloques configurables para manejar lotes extensos.
- Guarda configuraciones de trabajo y las recupera posteriormente.

## Tecnologías

- HTML, CSS y JavaScript
- PDF.js para previsualización de documentos
- pdf-lib y fontkit para generación e incrustación de tipografías
- SheetJS (`xlsx`) para importar planillas
- Web Workers para procesamiento sin bloquear la interfaz
- IndexedDB para guardar fuentes localmente
- LocalStorage para conservar la configuración visual

## Cómo funciona

1. Cargar el PDF base y una planilla Excel o CSV con los folios.
2. Definir la posición, estilo y tipografía para tiro y retiro.
3. Revisar una muestra y navegar entre los folios cargados.
4. Generar los archivos finales en bloques configurables.

El procesamiento ocurre en el navegador. La aplicación no requiere un servidor propio y no escribe archivos directamente en el equipo sin la autorización del navegador.

## Guardar y recuperar trabajos

La opción **Guardar trabajo** descarga un archivo `.folios.json` con la configuración del proyecto, incluyendo:

- posiciones, tamaños, rotación, alineación y color;
- tipografías y textos fijos;
- columnas de la planilla y tamaño de los bloques;
- nombres de los archivos relacionados.

La opción **Cargar carpeta trabajo** permite volver a asociar el proyecto con sus archivos cuando están almacenados en una misma carpeta.

## Ejecutar localmente

Abrir `index.html` en un navegador moderno con conexión a internet. Las bibliotecas externas se cargan desde CDN:

- PDF.js
- pdf-lib
- @pdf-lib/fontkit
- SheetJS / xlsx

## Estructura

```text
FoliosPDFStatic/
|-- index.html
|-- style.css
|-- js/
|   |-- app.js          # Interfaz e interacción visual
|   |-- pdf-engine.js   # Lectura y descarga de PDF
|   |-- pdf-worker.js   # Generación de PDFs en segundo plano
|   |-- fonts.js        # Almacenamiento local de tipografías
|   |-- state.js        # Estado de la aplicación
|   `-- utils.js        # Utilidades compartidas
|-- icons/
`-- docs/
    `-- assets/         # Capturas y demostraciones
```

## Limitaciones actuales

- El navegador puede solicitar permiso para descargar múltiples archivos.
- Las fuentes guardadas en IndexedDB permanecen solo en el navegador y equipo donde se cargaron.
- La aplicación depende de CDNs para cargar sus bibliotecas.
- Las guías inteligentes están implementadas, pero actualmente desactivadas.

## Próximos pasos

- Incorporar una versión autosuficiente sin dependencias CDN.
- Reactivar y mejorar las guías inteligentes.
- Añadir validaciones previas a la exportación.
- Ampliar las opciones de plantillas y automatización de producción.

## Autor

Desarrollado por John Gutiérrez Moreno para optimizar flujos de producción gráfica y foliado de documentos PDF.
