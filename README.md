# Marcador de pádel

Web app a pantalla completa para llevar el marcador de un partido de pádel con señas frente a la cámara del teléfono.

App: https://padel-marcador-iota.vercel.app

| Seña | Acción |
| --- | --- |
| ☝🏻 | Punto de Nosotros |
| ✋🏻 | Punto de Ellos |
| ✌🏻 | Dice el marcador en voz alta |
| 👎🏻 | Borra el último punto |

La seña se sostiene alrededor de 1 segundo. También se puede tocar la pantalla.

## Reglas por defecto

- En 40 iguales: 1 ventaja; si vuelve a iguales, punto de oro.
- Tie-break en 6-6, a 7 con diferencia de 2.
- Mejor de 3 sets, tercer set completo.

## Archivos

- `engine.js`: reglas del marcador y frase en español
- `signs.js`: lectura de las señas y tiempo de espera
- `app.js`: cámara, sonido, voz y pantallas
- `index.html`: diseño
- `sw.js`: funcionamiento sin internet
- `build.sh`: arma la carpeta `dist` y descarga el modelo de manos de Google (MediaPipe)

## Comandos

```
npm install
npm test
npm run build
```

La imagen de la cámara se procesa en el teléfono: no se graba ni se envía.
