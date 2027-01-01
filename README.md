# Marcador de pádel

Web app a pantalla completa para llevar el marcador de un partido de pádel con señas frente a la cámara del teléfono.

App: https://padelmarcador.vercel.app

| Seña | Acción |
| --- | --- |
| ☝🏻 | Punto de Nosotros |
| ✌🏻 | Punto de Ellos |
| ✋🏻 | Borra el último punto |
| 👎🏻 | Cambia el sacador por su compañero, solo con el game 0-0 |

☝🏻 y ✌🏻 se sostienen casi medio segundo; ✋🏻 y 👎🏻, 0,7 segundos. Entre una seña y otra hay que bajar la mano un instante. También se puede tocar la pantalla.

Se pueden cargar los nombres de los 4 jugadores: 1 y 3 son Nosotros, 2 y 4 son Ellos. El que saca aparece resaltado; al tocar su nombre se cambia por el compañero. Sin nombres, se muestra el número.

La bandera corta el partido antes del final: lo guarda como está (gana quien va arriba en sets, después en games) o empieza de cero.

Al terminar un set aparece un aviso con el ganador, el cambio de lado y quién saca. Queda en espera hasta tocar «Empezar set» o marcar el primer punto.

Al empezar, la pantalla «¿Quién saca?» espera a que se juegue el punto del saque: ☝🏻 si saca Nosotros (orden 1, 2, 3, 4) o ✌🏻 si saca Ellos (orden 2, 1, 4, 3). Esa seña no suma punto. El orden sigue de un set al otro.

## Segundo teléfono

«Mostrar en otro teléfono» da un QR y un código. El segundo teléfono muestra el mismo marcador, sin poder cambiarlo. Los dos necesitan internet; el principal sigue funcionando sin conexión y se pone al día solo.

## Reglas por defecto

- En 40 iguales: 1 ventaja; si vuelve a iguales, punto de oro.
- Tie-break en 6-6, a 7 con diferencia de 2.
- Mejor de 3 sets, tercer set completo.
- Cambio de lado al terminar cada set (se puede elegir el reglamento).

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

## Aviso por email

`api/start.js` manda un email cada vez que empieza un partido, con un enlace privado para ver ese marcador en vivo y terminarlo a distancia (`api/end.js`). La orden le llega al teléfono de la cancha en unos 10 segundos, si tiene la app abierta y con internet, deja en pantalla y en el historial el resultado de ese momento y no se puede deshacer. Si no responde en 25 segundos, el dueño ve el fallo en pantalla y recibe un email; la orden queda pendiente 6 horas. Necesita en Vercel las variables `AGENTMAIL_API_KEY`, `AGENTMAIL_INBOX` y `NOTIFY_TO`.

## Internet obligatorio al principio

Un partido nuevo solo empieza si el servidor confirma que lo recibió. Durante los primeros 5 minutos conectados, con más de 1 minuto sin respuesta el marcador queda en pausa y sigue solo cuando vuelve la conexión. Después se puede jugar sin internet. Los tiempos están en `app.js` (`NEED` y `GRACE`).

Si falla el email de partido nuevo, el partido empieza igual y el aviso se manda después con el motivo (`api/_mail.js`). `api/late.js` lo reintenta además una vez por día.

## Permiso por teléfono

Solo un teléfono aprobado por el dueño puede empezar partidos. La pantalla espejo no necesita permiso. El pedido sale con un nombre y un código de 4 números (`api/access.js`); el dueño recibe un email y decide en `telefonos.html` (`api/phones.js`). La lista está en un archivo privado de Vercel Blob (`phones.json`, variable `BLOB_READ_WRITE_TOKEN`). `GET /api/access` contesta `ok` si la lista se puede leer.

`telefonos.html` muestra también los partidos en juego de los teléfonos aprobados, con su puntaje y un enlace para verlos o terminarlos.
