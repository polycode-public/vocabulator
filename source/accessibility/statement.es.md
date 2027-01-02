# Accesibilidad

Esta página dice lo bien que las personas con una discapacidad pueden usar Polycode Vocabulator, qué hemos comprobado y qué no ha comprobado nadie todavía. Es del 2 de enero de 2027.

**En pocas palabras:** un programa no encontró ningún fallo abierto en la última comprobación. Ninguna persona que use un lector de pantalla cada día ha probado todavía la aplicación. Por eso no decimos que cumpla una norma.

## A qué aspiramos

Trabajamos con las Web Content Accessibility Guidelines, WCAG 2.2, en el nivel AA. Es una lista de reglas para sitios web del World Wide Web Consortium.

## Qué comprueba un programa

Estas comprobaciones se hacen antes de que cada cambio llegue al sitio. Miran cada página, cada lista y cada tipo de paso de una lección, antes y después de una respuesta.

| Qué | Cómo | Resultado |
|---|---|---|
| El código de cada página: nombres, funciones, títulos, colores | axe-core 4.14.1, con todas las reglas activas menos dos del nivel AAA. En claro y en oscuro, en una pantalla de 320 píxeles y en un portátil, en inglés y en un idioma inventado que va de derecha a izquierda | Ningún fallo |
| Solo el teclado | Un programa hace una lección entera con las teclas, también el orden de las palabras. Va a cada control de cada página con la tecla Tab | Se llega a cada control, en el orden de la página |
| El foco, que muestra dónde estás | Después de cada paso, el programa mira dónde está el foco y si algo lo tapa | Se ve cada vez, con un contraste de 3 a 1 o más |
| El tamaño de los botones y los enlaces | Cada uno se mide en una pantalla de 320 píxeles | 24 por 24 píxeles o más, y 44 de alto para los principales |
| Zoom al 400% | Una pantalla de 1280 píxeles al 400% muestra 320 píxeles | Nada se desplaza de lado a lado, salvo una tabla ancha en su propia caja |
| Más espacio entre letras, palabras y líneas | Las medidas de WCAG 1.4.12 | Nada se corta |
| Menos movimiento | Un dispositivo que lo pide | Nada se mueve, salvo un episodio que tú inicias |
| Qué se dice a un lector de pantalla | El programa lee lo que la aplicación envía a un lector de pantalla | Cada cambio se dice una vez |
| El idioma de cada texto | Cada palabra y cada frase en neerlandés de las lecciones | Está marcada como neerlandés, para que un lector de pantalla pueda decirla en neerlandés |
| Color | Una elección, la página abierta y una corrección | Cada una tiene también una forma o una palabra |

Un programa encuentra solo una parte de los problemas. No puede decir si algo es fácil de entender ni cómo suena un lector de pantalla.

## Qué tiene que comprobar una persona

| Comprobación | Estado |
|---|---|
| VoiceOver en un iPhone | Sin hacer todavía |
| VoiceOver en un Mac | Sin hacer todavía |
| TalkBack en un teléfono Android | Sin hacer todavía |
| NVDA en Windows | Sin hacer todavía |
| Control por voz y con un pulsador | Sin hacer todavía |
| Una prueba hecha por personas con una discapacidad | Sin hacer todavía |

## Qué sabemos

- **Neerlandés en las notas.** Una nota cita neerlandés dentro de una frase en inglés. La aplicación encuentra el neerlandés con su diccionario, y puede pasar por alto una palabra.
- **Español y francés en las notas.** La aplicación encuentra estas palabras por las palabras de la lección, y puede tomar una palabra de tu propio idioma por una de ellas.
- **El código QR** es una imagen. El enlace de al lado lleva el mismo progreso y más.
- **Los pasos para escuchar** necesitan una voz en el dispositivo. No aparecen cuando no hay ninguna.
- **Las cifras de visitas** que solo usamos nosotros tienen barras finas. La tabla de debajo tiene las mismas cifras.
- **Otros sitios.** No comprobamos los diccionarios, GitHub ni YouTube.

## Cuando algo no te funciona

Dínoslo, también cuando no sepas bien qué falla. Di qué página era, qué querías hacer y qué usas, como un lector de pantalla.

- [Escríbenos en GitHub](https://github.com/polycode-public/vocabulator/issues/new). Allí necesitas una cuenta, y todo el mundo puede leer lo que escribes. Así que no pongas nada privado.

Todavía no hay manera de contactar con nosotros sin una cuenta.
