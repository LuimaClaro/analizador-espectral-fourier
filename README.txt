====================================================================
  ANALIZADOR ESPECTRAL PROFESIONAL
  Síntesis de Fourier en tiempo real
====================================================================

DESCRIPCIÓN
-----------
Aplicación web interactiva para construir señales periódicas mediante
síntesis de Fourier. Permite ajustar amplitud y fase de hasta 10
armónicos y visualizar en tiempo real:

  - Dominio del tiempo: señal resultante de la superposición.
  - Espectro de magnitud: amplitud de cada armónico (lineal o dB).
  - Espectro de fase: desfase en radianes (rango -π a π).

Desarrollada como proyecto académico para la asignatura de
Telecomunicaciones.


ESTRUCTURA DEL PROYECTO
------------------------
  analizador-espectral/
  ├── index.html      → Estructura semántica HTML5
  ├── style.css       → Estilos, diseño responsivo y tokens CSS
  ├── app.js          → Lógica de la aplicación (ES6+)
  ├── README.txt      → Este archivo
  └── LLMs.txt        → Historial de interacciones con LLMs


TECNOLOGÍAS
-----------
  - HTML5 (Canvas API, ARIA, semántica)
  - CSS3 (Custom Properties, Grid, Flexbox, @media, sticky)
  - JavaScript ES6+ (Clases, módulo IIFE, requestAnimationFrame)
  - Sin dependencias externas ni frameworks


CARACTERÍSTICAS TÉCNICAS
-------------------------
  - Síntesis de Fourier con hasta 10 armónicos configurables
  - 2048 muestras por período para alta resolución temporal
  - Modo logarítmico (dB) con piso fijo en -60 dB
  - Persistencia de estado en localStorage (debounce 500 ms)
  - Presets: onda cuadrada, triangular y diente de sierra
  - Internacionalización ES/EN
  - Diseño responsivo: desktop (sticky sidebar), tablet y móvil
  - Accesible: WCAG AA, ARIA, :focus-visible, prefers-reduced-motion
  - Compatible: Chrome, Firefox, Safari, Edge


CÓMO EJECUTAR
-------------
  Opción 1 – Directamente en el navegador:
    Abrir index.html con doble clic (file://)

  Opción 2 – Con servidor local (recomendado):
    Python:  python -m http.server 8080
    Node:    npx serve .
    Luego abrir: http://localhost:8080

  Opción 3 – GitHub Pages:
    1. Subir el repositorio a GitHub
    2. Settings → Pages → Branch: main / root
    3. La app queda publicada en https://<usuario>.github.io/<repo>/


CONTROLES
---------
  Frecuencia fundamental  →  20 Hz a 2000 Hz
  Nº de armónicos         →  1 a 10
  Amplitud por armónico   →  0.00 a 2.00
  Fase por armónico       →  -π a π rad
  Escala dB               →  Alterna modo lineal / logarítmico
  Presets                 →  Cuadrada, Triangular, Sierra
  Reset                   →  Restaura amplitudes y fases a cero
  EN / ES                 →  Cambia idioma de la interfaz


BUGS CORREGIDOS DURANTE EL DESARROLLO
--------------------------------------
  (Ver LLMs.txt para el historial detallado)

  1. Modo dB: normalización incorrecta producía barras negativas
  2. Variable dt no utilizada en getSignal() (dead code)
  3. Botón dB no actualizaba texto al cambiar idioma
  4. localStorage.setItem síncrono en cada pixel del slider → freeze
  5. Constructor sobreescribía el estado cargado de localStorage
  6. setAllHarmonics no garantizaba longitud correcta del array
  7. Math.max(...array2048) con spread → stack overflow potencial
  8. applyLang() llamaba renderAll() sin RAF → doble render
  9. numHarmonicsSlider regeneraba DOM sin verificar si cambió
  10. Doble scroll anidado (aside + harmonics-container) → corte visual
  11. Etiquetas del espectro de fase sin zonas reservadas → solapamiento


MEJORAS DE DISEÑO WEB APLICADAS
---------------------------------
  - Sistema de tokens CSS (colores, tipografía, radios, transiciones)
  - Escala tipográfica de 5 pasos con variables CSS
  - Layout desktop con columnas (gráficas 3fr + controles 1fr sticky)
  - :focus-visible para navegación por teclado
  - aria-label en canvas, aria-live en métricas dinámicas
  - Firefox: -moz-range-thumb / -moz-range-track
  - prefers-reduced-motion: desactiva shadowBlur y animaciones
  - Scrollbar personalizado al tema oscuro
  - Prefijos A: / φ: en sliders para no depender solo del color


AUTORES
-------
  Estudiante: [Nombre]
  Carrera: Ingeniería en Telecomunicaciones
  Asignatura: [Nombre de la asignatura]
  Fecha: Febrero 2026


LICENCIA
--------
  MIT License — libre para uso académico y personal.

====================================================================
