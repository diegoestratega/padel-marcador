# Marcador de pádel

Web app a pantalla completa para llevar el marcador de un partido de pádel con señas frente a la cámara del teléfono.

App: https://padelmarcador.vercel.app

| Seña | Acción |
| --- | --- |
| ☝🏻 | Punto de Nosotros |
| ✌🏻 | Punto de Ellos |
| ✋🏻 | Borra el último punto (se sostiene un poco más) |

La seña se sostiene alrededor de 1 segundo. También se puede tocar la pantalla.

El saque se muestra por jugador: 1 y 3 son Nosotros, 2 y 4 son Ellos. Al tocar «Saca» se cambia por el compañero.

La bandera corta el partido antes del final: lo guarda como está (gana quien va arriba en sets, después en games) o empieza de cero.

## Segundo teléfono

«Mostrar en otro teléfono» da un QR y un código. El segundo teléfono muestra el mismo marcador, sin poder cambiarlo. Los dos necesitan internet; el principal sigue funcionando sin conexión y se pone al día solo.

## Reglas por defecto

- En 40 iguales: 1 ventaja; si vuelve a iguales, punto de oro.
- Tie-break en 6-6, a 7 con diferencia de 2.
- Mejor de 3 sets, tercer set completo.

## Archivos

- `engine.js`: reglas del marcador y rotación del saque
- `signs.js`: lectura de las señas y tiempo de espera
- `app.js`: cámara, sonido y pantallas
- `link.js`, `code.js`, `api/score.js`: conexión con el segundo teléfono
- `index.html`: diseño
- `sw.js`: funcionamiento sin internet
- `build.sh`: arma la carpeta `dist` y descarga el modelo de manos de Google (MediaPipe)

## Comandos

```
npm install
npm test
npm run build
```

La imagen de la cámara se procesa en el teléfono: no se graba ni se envía. Al compartir solo viajan los puntos y los nombres.
