# Bote

**Jugar:** https://alperonoberto.github.io/bote-ping-pong/

Ping pong de feria para el navegador. Cada golpe engorda el **bote** y quien gana el punto se lo lleva entero.
Contra un bot o en línea, con ratón o con el dedo, sin instalar nada y sin servidor propio.

## Cómo se juega

- **Mover:** la raqueta sigue al ratón o al dedo. Colócala donde se cierra el aro.
- **Golpe fuerte:** haz clic justo antes del impacto. Con el aro en amarillo, clavas la bola. En el móvil, desliza rápido hacia arriba o toca con otro dedo.
- **Efecto:** el gesto manda. Hacia un lado, la bola va y se curva hacia allí; hacia arriba acelera; hacia abajo se queda corta.

| Elemento | Qué hace |
| --- | --- |
| Bote | Empieza en 1, sube cada 4 golpes y tiene tope en 12 |
| Diana | Botar en ella suma 1 al bote |
| Duende | Tres golpes clavados encienden la raqueta: el siguiente golpe fuerte es rapidísimo y suma 2 |
| Farolillos | Dan una bonificación si la bola los atraviesa: bote ×2, ×3 o +3, raqueta grande, encoger al rival, bola loca, bola fantasma, cámara lenta y salvavidas |

Hay dos modos: **Feria** (a 41, con todo lo anterior) y **Clásico** (a 11, con dos de ventaja y sin bonificaciones).

## En línea

- **Partida rápida:** entra en una mesa pública o abre una.
- **Crear sala:** código y enlace para hasta 8 personas. Juegan dos; quien gana se queda y el siguiente de la cola le reta.
- Mientras no llega nadie, juegas con un bot. Si se va quien abrió la sala, otra persona la reabre con el mismo código y empieza partida nueva.

Los navegadores se conectan entre sí con WebRTC y el servicio gratuito de [PeerJS](https://peerjs.com) los presenta. Cuando la conexión directa no es posible, como suele pasar entre dos móviles con datos, los mensajes van cifrados por un servidor MQTT público (EMQX o HiveMQ). Son servicios compartidos y sin garantías, pensados para pruebas: valen para jugar entre amigos, no para mucho público.

[Prueba de conexión](https://alperonoberto.github.io/bote-ping-pong/conexion.html): dice si se puede jugar en línea desde una red.

Con conexión directa, las personas de una sala pueden llegar a ver la IP de las demás. No hay protección seria contra trampas.

## Publicarlo en GitHub Pages

No hay que compilar nada. En **Settings → Pages**, elige *Deploy from a branch*, rama `main`, carpeta `/ (root)`. Con el plan gratuito, el repositorio tiene que ser público.

## Desarrollo

```sh
npm start   # http://localhost:8080
npm test    # física, bonificaciones, salas y bots
```

Para probar las salas sin internet: `npx --package=peer peerjs --port 9000` y abre `http://localhost:8080/?signal=9000` en dos ventanas. Con `&mqtt=PUERTO` usa un servidor MQTT local por WebSocket.

| Archivo | Contenido |
| --- | --- |
| `js/config.js` | Reglas, bonificaciones y dificultad: aquí se ajusta el equilibrio |
| `js/ball.js` | Trayectorias y efectos |
| `js/game.js` | Mesa, marcador, cola y bote |
| `js/bot.js` | Bots |
| `js/net.js`, `js/relay.js` | Salas y repetidor |
| `js/view.js`, `js/icons.js` | Escena y dibujos |
| `js/hud.js`, `js/audio.js`, `js/main.js` | Marcador, sonido, menús y entrada |

Usa [three.js](https://threejs.org) y [PeerJS](https://peerjs.com) (MIT) y las tipografías Shrikhand y Bricolage Grotesque (OFL), incluidas con sus licencias.
