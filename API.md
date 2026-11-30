# Référence de l'API des modules DashLink (api 1 et 2)

`"api": 2` ajoute, pour les écrans qui se connectent au téléphone (Kove) : l'écoute TCP, le Wi-Fi rejoint
après le démarrage (événement `network`) et les écritures BLE à l'arrêt. Un module `"api": 1` tourne toujours
comme avant ; DashLink refuse un `api` plus récent que lui.

Types exacts : [types/dashlink.d.ts](types/dashlink.d.ts). Guide pas à pas : [README.md](README.md).

## Manifeste (`manifest.json`)

```json
{
  "api": 1,
  "id": "org.toi.mon-module",
  "name": "Mon module",
  "version": "1.0.0",
  "author": "Toi",
  "description": "Ce qu'il apporte au motard (300 caractères au plus).",
  "permissions": ["ride", "voice"],
  "screen": {
    "main": "moto.js",
    "wifi": { "udp": [2000, 2002], "tcp": [8080] },
    "bluetooth": { "rfcomm": ["00001101-0000-1000-8000-00805f9b34fb"], "channels": [1] },
    "frames": { "maxWidth": 800, "maxHeight": 480, "maxFps": 10, "formats": ["h264"] }
  },
  "cockpit": { "main": "index.html", "script": "logique.js", "bike": "moto.html" },
  "settings": [
    { "id": "bitrate", "label": "Netteté de l'image", "type": "choice", "default": 3000000,
      "options": [{ "value": 1500000, "label": "Économe" }, { "value": 3000000, "label": "Normale" }, { "value": 6000000, "label": "Très nette" }] },
    { "id": "fps", "label": "Images par seconde", "type": "number", "default": 15, "min": 5, "max": 30, "step": 5, "unit": "i/s",
      "help": "Plus d'images, plus de batterie et de Wi-Fi." },
    { "id": "keepAwake", "label": "Garder l'écran éveillé", "type": "toggle", "default": true }
  ]
}
```

| Champ | Règle |
|---|---|
| `id` | 3 à 64 caractères : minuscules, chiffres, `.` et `-` ; à toi pour toujours une fois publié |
| `version` | `x.y.z`, toujours plus grande d'une publication à l'autre |
| `name`, `author` | 40 et 60 caractères au plus |
| `screen` | Pilote d'écran : script `main`, et au moins une liaison déclarée (8 ports au plus par type) |
| `screen.wifi` | `udp`, `tcp` : ports ; `lowLatency`, `multicast` (vrais par défaut) : à `false`, DashLink lâche le Wi-Fi faible latence ou le verrou multicast pendant que ton module tourne, pour essayer |
| `screen.bluetooth` | `rfcomm` : UUID des services (8 au plus) ; `channels` : canaux RFCOMM ouverts par numéro, 1 à 30 (8 au plus) ; `ble` : `{ "<service>": ["<caractéristique>", …] }`, 8 services et 16 caractéristiques par service au plus |
| `screen.detect` | Ce qui reconnaît l'écran : `bluetoothName` (débuts de noms Bluetooth), `wifiName` (débuts de noms de Wi-Fi), `service` (UUID annoncés). DashLink met ton pilote en tête du catalogue, « Fait pour ta moto », chez les motards dont la moto correspond, et s'en sert pour chercher l'écran à portée (Bluetooth) |
| `screen.brand` | Nom de l'onglet de ton écran dans Moto › Écran de la moto (ex. `"Kove"`) : 1 à 12 lettres, chiffres, espaces ou tirets, jamais « Aucun », « Royal Enfield » ni « BMW ». Absent : le nom du module jusqu'à la parenthèse (« Kove (ThinkerRide) » → « Kove ») |
| `screen.detect.qr` | Api 2 : format du QR code de connexion affiché par l'écran ; DashLink le lit et règle le Wi-Fi (et l'appareil Bluetooth) sans saisie. Voir « QR code de l'écran » |
| `screen.frames` | Images du guidage : 16 à 1920 pixels de côté, 1 à 30 images/s, formats `h264`, `rgba`, `jpeg` |
| `cockpit` | Cockpit : `main` (HTML du téléphone, sans script), `script` (logique, facultatif), `bike` (HTML pour l'écran de la moto, facultatif) |
| `settings` | Réglages proposés au motard, 12 au plus, avec ta valeur par défaut. DashLink dessine la page (Moto › Modules › Réglages du module, et l'Atelier). `id` : lettres, chiffres et `_` ; `label` : 40 caractères ; `help` : 120 caractères, facultatif. `type` : `toggle` (`default` vrai ou faux), `number` (`min`, `max`, `step` facultatif, 1 000 crans au plus, `unit` facultatif) ou `choice` (`options` : 2 à 8 `{ value, label }`, `value` texte ou nombre). Les valeurs arrivent dans `start.settings`, puis dans l'événement `settings` à chaque changement. Aucun accès en plus, rien de secret (le mot de passe Wi-Fi reste chez DashLink), et tes plafonds restent ceux du manifeste : un débit ou une taille d'image hors limites est refusé comme toujours |

Un module peut déclarer `screen`, `cockpit`, ou les deux (deux scripts séparés, qui ne se parlent pas).

### Permissions

| Permission | Donne |
|---|---|
| `ride` | Vitesse, cap, altitude, heure, GPS valable, nuit, profil (route, voyage, tout-terrain) |
| `guidance` | Manœuvre suivante, distances, rue, direction, limitation de vitesse |
| `position` | Latitude et longitude exactes. **Catalogue seulement**, à justifier à la relecture |
| `voice` | Annonces vocales dans le casque |
| `report` | Signaler un danger à la position actuelle (sans voir la position) |
| `group` | Sortie de groupe : prénom, distance, direction, arrêt de chaque membre ; regroupement, serre-file. Jamais leur position |
| `hazards` | Dangers signalés à moins de 5 km (type, distance, devant ou non) et alerte en cours |
| `weather` | Pluie annoncée sur le trajet |
| `stops` | Prochaine étape de l'itinéraire, autonomie d'essence |
| `terrain` | Pente la plus forte à venir (tout-terrain) |
| `trip` | Enregistrement du trajet en cours, distance enregistrée |
| `media` | Musique en cours (titre, artiste, lecture) ; en appel ou non (jamais l'appelant) |
| `contest` | Compétition : prochain waypoint, écart à la trace |
| `bikeData` | Données de la moto remontées par son pilote d'écran (essence, rapport, pneus…) |

Le motard voit la liste avant d'installer. Sans permission, `ride` ne contient que `bikeLinked`.

## Contrat

```js
globalThis.dashlinkModule = {
  onEvent(events) { /* … */ return actions; },   // peut aussi renvoyer une promesse
};
```

DashLink appelle `onEvent` avec un **lot** d'événements (jusqu'à 256) et exécute les actions renvoyées.
Chaque appel doit finir en **200 ms** sur le téléphone, sinon le module est arrêté (et relancé 3 fois au plus
pour un pilote d'écran). Mémoire : 64 Mo. Les octets sont des `Uint8Array`, dans les deux sens.

Disponible : JavaScript standard (`Math`, `JSON`, `Date`, `BigInt`, `TextEncoder` absent : encode toi-même),
`DashLink.random(n)` (aléa sûr, 512 octets par lot au plus), `DashLink.crypto` (voir plus bas). Absent : `fetch`, `XMLHttpRequest`, `WebSocket`,
`setTimeout`, `setInterval`, `crypto`, `document`, `import()`.

## Événements

| `type` | Champs | Quand |
|---|---|---|
| `start` | `api`, `permissions`, `settings`, `bike` | Au lancement. `settings` : `{ id: valeur }` pour chaque réglage du manifeste (choix du motard, sinon ta valeur par défaut). `bike` (pilote d'écran) : `address`, `prefix`, `broadcast`, `gateway` (souvent l'écran), `ssid`, `bluetooth` |
| `settings` | `settings` | Le motard a changé un réglage, même en roulant : toutes les valeurs, comme dans `start`. À toi de les appliquer (nouvelle demande `frames`, rythme d'une minuterie…) |
| `ride` | voir ci-dessous | Environ chaque seconde |
| `timer` | `id` | Échéance d'une minuterie |
| `refused` | `reasons` | Actions du lot précédent refusées, avec la raison |
| `stop` | | Arrêt demandé : dernières trames de politesse (seuls les `send` sont exécutés, et 4 `bleWrite` au plus en api 2, envoyés avant que DashLink coupe le Bluetooth) |
| `opened` | `channel`, `host?`, `port?` | Liaison ouverte (pilote d'écran). Écoute TCP : à la connexion de l'écran, avec son adresse |
| `network` | `joined`, `address?`, `prefix?`, `broadcast?`, `gateway?`, `ssid?` | Api 2, module qui déclare Bluetooth et Wi-Fi : il démarre en Bluetooth seul (`start` sans adresse), DashLink cherche le Wi-Fi en continu et l'annonce ici quand il est rejoint ; `joined: false` quand il est perdu (les liaisons Wi-Fi sont alors fermées) |
| `closed` | `channel`, `error?`, `errorClass?`, `step?`, `cause?`, `ms?`, `bond?`, `replaced?` | Liaison perdue ou jamais ouverte (écoute TCP sans écran dans le délai : `step: "accept"` ; écran reconnecté : `replaced: true`, puis `opened`). `step` : `connect`, `accept`, `read` ou `write` ; `errorClass` et `cause` : l'exception d'Android telle quelle ; `ms` : durée de la tentative ; `bond` : appairage à ce moment (Bluetooth) |
| `ble` | `channel`, `op`, `status`, … | BLE : `op: "services"` à l'ouverture (table GATT complète de l'écran, `mtu`), puis le résultat de chaque `bleRead` (`data`), `bleWrite`, `bleNotify`. `status` : code GATT d'Android (0 = réussi) |
| `bond` | `state`, `previous`, `reason?`, `error?` | Appairage Bluetooth : `none`, `bonding`, `bonded` (après `pair`, ou quand il change) |
| `device` | `address`, `name`, `bond`, `deviceType`, `majorClass?`, `deviceClass?`, `uuids`, `sdp?`, `adapterOn?`, `error?` | Fiche de l'appareil Bluetooth choisi (après `inspect`) ; `sdp: true` quand ses services viennent d'être relus sur l'appareil |
| `recv` | `channel`, `data`, `host?`, `port?`, `service?`, `characteristic?` | Données reçues de l'écran (BLE : notification ou indication de cette caractéristique) |
| `frame` | `format`, `width`, `height`, `key`, `pts` (µs), `data` | Image du guidage (après `frames`). Seule la plus récente attend : tu ne prends jamais de retard. Jusqu'à 10 images neuves par seconde (position estimée entre deux mesures GPS, en roulant) ; au-delà de ce que tu demandes en `fps`, la dernière est répétée |
| `tap` | `id` | Appui sur un élément `data-tap="id"` (cockpit, téléphone seulement) |
| `display` | `phone`, `bike` | Affichages ouverts du cockpit : `phone` (vrai ou faux), `bike` (`{width, height}` ou `null`). Envoyé à chaque changement |
| `button` | `command` | Bouton du guidon (joystick de la moto), mêmes noms que l'action `joystick` (cockpit) |

### `ride`

| Champ | Permission | Sens |
|---|---|---|
| `bikeLinked` | aucune | Écran de la moto relié |
| `time`, `clock` | `ride` | Millisecondes depuis 1970 ; heure locale `"HH:MM:SS"` |
| `gps`, `night`, `profile` | `ride` | GPS valable ; nuit ; `ROAD` ou `OFFROAD` (le profil Voyage a été fusionné dans Route) |
| `speedKmh`, `heading`, `altitude` | `ride` | Absents sans GPS. Cap en degrés (0 = nord), altitude en mètres |
| `lat`, `lon` | `position` | Position exacte |
| `guidance` | `guidance` | En guidage : `metersToManeuver`, `turnAngle` (−180…180, négatif = gauche), `metersRemaining`, `instruction`, et si connus `thenAngle`, `secondsRemaining`, `speedLimit`, `roundaboutExit`, `offTrackMeters`, `maneuver`, `road`, `ref`, `towards` |
| `speedLimit` | `guidance` | Sans guidage : limitation de la route actuelle, si connue |
| `group` | `group` | `[{name, meters, bearing, stopped, ageS, role?}]` (distance et direction depuis toi) ; `regroupMeters`, `sweeperGap` |
| `hazards`, `alert` | `hazards` | `[{type, meters, ahead}]` (10 au plus, les plus proches) ; `alert` : `{type, meters?, stillThere?}` |
| `rainInMin` | `weather` | Pluie dans tant de minutes |
| `nextStop`, `fuelRangeKm` | `stops` | `{name, meters}` ; autonomie en km (celle de la moto si son pilote la donne) |
| `slopeAhead` | `terrain` | Ex. `"↗ 18 % à 600 m"` |
| `recording`, `recordedMeters` | `trip` | |
| `media`, `inCall` | `media` | `{title, artist, playing}` |
| `contest`, `contestOffMeters` | `contest` | Ex. `"WP 4 · 1,2 km"` |
| `bike` | `bikeData` | Dernières données de la moto (30 s au plus) : voir l'action `bikeData` |

## Actions

### Communes

| Action | Effet | Limites |
|---|---|---|
| `{type:'timer', id, ms, repeat?}` | Minuterie (événement `timer`) | 10 ms à 1 h, 16 au plus |
| `{type:'timer', id, cancel:true}` | Annule | |
| `{type:'log', text, level?}` | Journal (Atelier des modules) | 2 000 caractères, 200 par seconde |
| `{type:'say', text}` | Voix dans le casque | `voice` ; 140 caractères ; une toutes les 3 s |
| `{type:'command', name}` | Commande de DashLink, comme un bouton du guidon : `zoomIn`, `zoomOut`, `arrowMode`, `startGuidance`, `stopGuidance`, `nextProfile`, `nextFriend` | Une toutes les 0,5 s |

### Pilote d'écran

| Action | Effet | Limites |
|---|---|---|
| `{type:'open', channel, kind:'udp', localPort?, broadcast?}` | Socket UDP sur le Wi-Fi de l'écran | `localPort` : 0 ou déclaré |
| `{type:'open', channel, kind:'tcp', host, port}` | Connexion TCP | `host` dans le réseau de l'écran, `port` déclaré |
| `{type:'open', channel, kind:'tcp', server:true, localPort, acceptTimeoutMs?}` | Api 2 : le téléphone écoute sur son adresse dans le Wi-Fi de l'écran ; `opened` quand l'écran s'y connecte. L'écoute reste ouverte : une reconnexion remplace l'ancienne | `localPort` déclaré (`screen.wifi.tcp`), une écoute par port, ni `host` ni `port` ; seule la passerelle du Wi-Fi est acceptée ; `acceptTimeoutMs` 1 000 à 600 000 (60 000 par défaut) ; Wi-Fi rejoint |
| `{type:'open', channel, kind:'rfcomm', uuid, secure?, server?}` | Bluetooth RFCOMM avec l'appareil choisi. `secure` (vrai par défaut) : liaison chiffrée ; `server` : le téléphone annonce le service et attend que la moto s'y connecte (60 s, seule la moto choisie est acceptée) | UUID déclaré |
| `{type:'open', channel, kind:'rfcomm', rfcommChannel, secure?}` | RFCOMM par numéro de canal, pour les écrans qui n'annoncent pas leur service | Canal déclaré (`screen.bluetooth.channels`) |
| `{type:'open', channel, kind:'ble', mtu?, priority?}` | BLE, le téléphone se connecte à l'écran choisi ; `mtu` 23 à 517 ; `priority` `low`, `balanced`, `high` | Services déclarés (`screen.bluetooth.ble`) |
| `{type:'bleRead', channel, service, characteristic}` | Lecture (résultat dans `ble`) | Caractéristique déclarée |
| `{type:'bleWrite', channel, service, characteristic, data, response?}` | Écriture, avec réponse par défaut (`response: false` : sans) | Déclarée ; 512 octets ; mêmes plafonds de débit que `send` |
| `{type:'bleNotify', channel, service, characteristic, on?}` | Notifications ou indications (selon la caractéristique) : elles arrivent en `recv` | Déclarée |
| `{type:'pair'}` | Appairage avec l'appareil choisi (Android affiche le code) ; suite dans `bond` | Un `pair` ou `inspect` toutes les 2 s |
| `{type:'inspect', sdp?}` | Fiche de l'appareil (événement `device`) ; `sdp: true` relit ses services sur l'appareil (second `device`) | |
| `{type:'send', channel, data, host?, port?}` | Envoi (`host`/`port` en UDP) | Adresse IPv4 du réseau de l'écran (diffusion comprise), port déclaré ; 65 507 octets ; 3 000 envois et 4 Mo par seconde |
| `{type:'close', channel}` | Ferme | 8 liaisons ouvertes au plus |
| `{type:'frames', width, height, fps, format, bitrate?, insets?}` | Demande les images du guidage, à cette taille. `bitrate` (bit/s) : par défaut ~0,13 bit par pixel affiché (600 × 1024 à 30 images/s : ~2,4 Mbit/s), jamais moins de 102 kbit/s. `insets` (`left`, `top`, `right`, `bottom`) : bandeaux que l'écran dessine par-dessus ; ils restent noirs, et le guidage comme les cockpits (`display`) dessinent dans le reste. Zone utile plus haute que large : mise en page portrait (manœuvre, distance et rue en haut, carte sur toute la hauteur, arrivée et limitation en bas ; vitesse seulement sans `insets`, l'écran l'affichant alors lui-même) | Dans `screen.frames` ; `bitrate` de 100 000 à 8 000 000 ; zone utile de 16 × 16 au moins |
| `{type:'frames', stop:true}` | Plus d'images | |
| `{type:'joystick', command}` | Commande de DashLink depuis le joystick de la moto | `ZOOM_IN`, `ZOOM_OUT`, `RECENTER`, `VOLUME_UP`, `VOLUME_DOWN`, `MUTE`, `START_NAVIGATION`, `STOP_NAVIGATION`, `ANSWER_CALL`, `START_MUSIC`, `NAVIGATION_NOTIFICATION`, `REMOVE_WAYPOINT`, `ROADSIDE_ASSISTANCE` |
| `{type:'status', connected, text}` | État montré au motard | 80 caractères |
| `{type:'bikeData', …}` | Données lues sur la moto, transmises aux cockpits (`bikeData`) ; `rangeKm` remplace l'estimation d'essence de DashLink | Deux fois par seconde ; champs : `fuelPct`, `rangeKm`, `gear` (`N`, `1`…`9`), `tyreFrontBar`, `tyreRearBar`, `engineTempC`, `airTempC`, `odometerKm`, `batteryV`, `warnings` (8 textes). Les autres sont ignorés |

### Cockpit

| Action | Effet | Limites |
|---|---|---|
| `{type:'ui', op:'text', id, text}` | Texte d'un élément | 2 000 caractères |
| `{type:'ui', op:'class', id, name, on}` | Ajoute ou retire une classe | |
| `{type:'ui', op:'style', id, prop, value}` | Une propriété CSS | |
| `{type:'ui', op:'html', html}` | Remplace tout l'affichage (filtré) | 64 000 caractères |
| `display: 'phone'` ou `'bike'` | Ajouté à une action `ui` : ne vise qu'un affichage. Sans lui, les deux | |
| `{type:'vibrate', ms}` | Vibration | 10 à 1 000 ms |
| `{type:'report', hazard}` | Danger à la position actuelle, partagé avec les autres motards | `report` ; `DANGER`, `GRAVEL`, `ROADWORKS`, `CLOSED` ; un toutes les 10 s |

Une action refusée n'arrête rien : elle revient dans `refused` avec sa raison, et dans le journal.

## Affichage d'un cockpit

HTML et CSS ordinaires, filtrés par DashLink : texte, titres, listes, tableaux, `button`, `img`, `progress`,
`meter`, `style`, et le SVG de base (`svg`, `g`, `path`, `circle`, `rect`, `line`, `polyline`, `polygon`,
`ellipse`, `text`, dégradés). Retirés : `script`, attributs `on…`, `a`, `form`, `iframe`, `object`, `meta`,
`link` (sauf une feuille de style du paquet), et toute adresse extérieure. Images : fichiers du paquet
(`<img src="logo.png">`) ou `data:image/…`. Polices : fichiers du paquet (`@font-face`).

## Cockpit sur l'écran de la moto

Avec `cockpit.bike`, le motard peut choisir ton cockpit pour l'écran de sa moto (Réglages › En roulant › Écrans du cockpit),
sur toute moto dont l'écran affiche une image (pilote d'écran qui demande des `frames`).

- **Une seule logique, deux affichages.** Les mêmes actions `ui` mettent à jour le téléphone et la moto (les
  id absents d'une page sont ignorés). `display` dans une action vise un seul des deux.
- **Taille :** celle des images demandées par le pilote de la moto (526 × 300 pour le Tripper). L'événement
  `display` te la donne ; ta page se met en page en CSS (`vw`, `vh`, flex). 1 pixel CSS = 1 pixel de l'écran.
- **La carte :** un élément `data-dl="carte"` réserve une zone où DashLink dessine son guidage (carte, flèche,
  distance), proportions gardées. Tu ne reçois jamais la carte elle-même.
- **Pas tactile :** l'écran de la moto ne reçoit pas d'appui. Les boutons du guidon arrivent en événements
  `button`, et le motard peut toujours agir depuis le téléphone.
- Mêmes règles que sur le téléphone : HTML filtré, aucun script, aucune adresse extérieure.

Aperçu : `node tools/dashlink.mjs cockpit <dossier> --taille 526x300` montre le téléphone et la moto côte à côte.

## Wi-Fi : comprendre pourquoi un téléphone marche et pas l'autre

Pendant que ton module tourne, DashLink note au journal du module, daté :
- **la liaison** : jonction au Wi-Fi de l'écran, adresse, passerelle, changements d'adresses, réseau bloqué,
  sur le point d'être perdu, ou perdu ;
- **l'état du téléphone**, relevé toutes les 5 s et noté quand il change :
  - lien Wi-Fi : signal, fréquence, débits, norme ;
  - écran allumé ou éteint, Doze, économiseur de batterie, optimisation de la batterie ;
  - réseau par défaut ;
- **les trous de réception** : plus de 1,5 s sans rien d'un écran qui parlait régulièrement.

Tout part avec la capture exportée (lignes `#!`), avec le modèle du téléphone et sa version d'Android.

Prends la même session sur deux téléphones, puis compare :

```
node tools/dashlink.mjs diff pixel3.txt pixel7.txt --depuis 0030
```

La comparaison s'aligne sur le premier paquet de l'écran qui commence par ces octets, par exemple la demande
qui suit « Navigation ». Elle montre :
- le rythme de chaque liaison ;
- l'état des deux téléphones à ce moment ;
- les paquets qui suivent, côte à côte, avec le premier écart ;
- si le téléphone a répondu, et en combien de temps.

## Bluetooth : mener la connexion

Le motard choisit sa moto (Moto › Modules, sous ton pilote, ou Atelier › Bluetooth de la moto) parmi les
appareils appairés, ou parmi les écrans trouvés à portée : DashLink mène lui-même une recherche BLE de 20 s,
filtrée par `screen.detect` (services annoncés, débuts de noms), pour les écrans qui ne sont jamais appairés
(GATT sans appairage). L'adresse retenue est gardée : les connexions suivantes se font sans recherche. Ton module
ne voit et ne touche que cet appareil ; `start.bike.bluetooth` vaut `true` qu'il soit appairé ou non. Un écran
seulement Bluetooth (rien sous `screen.wifi`) démarre ton module sans Wi-Fi.

### QR code de l'écran (api 2)

Si l'écran affiche un QR code de connexion, décris son format sous `screen.detect.qr` : le motard le prend en
photo depuis DashLink, qui enregistre le Wi-Fi et, si le nom Bluetooth de l'écran est son SSID, cherche cet
écran à portée et le choisit sans liste. Le mot de passe reste dans DashLink : ton module ne le voit jamais.

```json
"detect": { "bluetoothName": ["CQKY"], "qr": {
  "prefix": ["http://g.thinkerride.com?", ""],
  "fields": ["ssid", "password"],
  "keys": { "ssid": "ssid", "password": "pwd" },
  "ignore": ["http://g.thinkerride.com/download"],
  "bluetoothName": "ssid"
} }
```

| Clé | Sens |
|---|---|
| `prefix` | Débuts acceptés (8 au plus) ; `""` accepte un jeton brut. Le plus long qui correspond est retiré, puis un `?` |
| `fields` | Champs positionnels séparés par `&`, dans l'ordre : `ssid`, `password`, `-` (ignoré) |
| `keys` | Champs `clé=valeur` : nom de la clé du SSID et du mot de passe ; ils passent avant les positionnels |
| `ignore` | Débuts des QR codes à refuser avec un message clair (lien de l'appli de la marque) |
| `bluetoothName` | `"ssid"` : le nom Bluetooth de l'écran est son SSID |
| `wpa3` | `true` si le Wi-Fi de l'écran est en WPA3 (WPA2 par défaut) |

Les valeurs avec `%` sont décodées comme une URL. SSID de 1 à 32 caractères, mot de passe de 8 à 63. Vérifie ton
format avec `node tools/dashlink.mjs qr <dossier> "<texte du QR code>"`.

Quand ça ne marche pas, tout remonte :
- l'événement `closed`, avec l'étape et l'exception d'Android ;
- l'appairage (`bond`) et les services annoncés (`device`) ;
- le journal du module, daté.

Ce journal est copié dans la capture exportée (lignes `#! <ms> <texte>`, ignorées au rejeu). Pour voir sous
DashLink, active le **journal HCI Bluetooth** dans les options pour les développeurs d'Android, puis récupère-le
avec `adb bugreport`.

**BLE.** Les opérations attendent leur tour : Android n'en fait qu'une à la fois. Chaque échec revient avec son
code GATT. L'appairage et ses clés restent chez Android ; ton module ne les voit jamais. Les services de mise à
jour du logiciel de l'écran sont refusés, au dépôt comme sur le téléphone :
- Nordic DFU ;
- mcumgr ;
- Silicon Labs OTA ;
- TI OAD ;
- Dialog SUOTA.

Un pilote ne reprogramme jamais l'écran d'une moto. Le téléphone en rôle périphérique (l'écran se connecte à lui en
BLE) n'est pas encore possible.

Hors de portée des modules, car gérés par Android : profils audio (HFP, A2DP) et nom Bluetooth du téléphone.

## Cryptographie (`DashLink.crypto`)

Calculée dans le bac à sable, synchrone, vérifiée face à la cryptographie d'Android :
- SHA-1, SHA-256, HMAC-SHA1, HMAC-SHA256 ;
- AES 128, 192 et 256 bits, en ECB, CBC (bourrage PKCS#7), CTR et GCM (iv de 12 octets, étiquette de 16 octets) ;
- ECDH P-256 : `generate()`, `derive(privée, publiqueDeLÉcran)`.

Les clés publiques sont non compressées (65 octets). Les signatures types exactes sont dans
[types/dashlink.d.ts](types/dashlink.d.ts). Ce n'est pas en temps constant : assez pour parler à un écran, pas pour
garder un secret face à quelqu'un qui mesure ton téléphone.

## Paquet

Un zip `.dlx` du dossier (fait par `tools/dashlink.mjs pack`) : 8 Mo au plus, 4 Mo par fichier, 200
fichiers ; noms en lettres, chiffres, `-`, `_`, `.` et `/`.

## Captures (rejeu)

Une ligne par paquet, `#` pour les métadonnées :

```
# ssid: RE_EXEMPLE_1234
1250	<	rx	0016000200000000…      reçu de l'écran sur la liaison « rx »
1260	>	cmd	0016000200000000…      envoyé par le module sur « cmd »
```

Temps en millisecondes depuis le début, octets en hexadécimal. En-têtes lus par le rejeu : `ssid`,
`passerelle` (adresse de l'écran, 192.168.1.1 par défaut), `mtu` (BLE). Api 2 : le Wi-Fi est annoncé
(`network`) à la ligne de journal `#! <ms> Wi-Fi rejoint`, sinon juste avant le premier paquet hors
Bluetooth ; une écoute TCP s'ouvre (`opened`) au premier paquet de l'écran sur sa liaison. À l'import d'une
capture réseau, une connexion ouverte par l'écran prend le nom du port du téléphone (`tcp-17818`). Les gros envois (vidéo) sont tronqués
(`…taille`) : le rejeu ne renvoie que ce que l'écran a envoyé.
