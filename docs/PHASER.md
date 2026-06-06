# Phaser 3 — Usage Guide

Reference for this project. Phaser **3.88.2** (see `project.config`).
All snippets below are taken from (or written to match) the code in `src/`.

**Official docs (authoritative):** https://docs.phaser.io/
**API by class:** https://docs.phaser.io/api-documentation/
**Game config types:** https://docs.phaser.io/api-documentation/typedef/types-core

---

## 1. Project Layout

```
.
├── index.html              # <script src="./phaser.js"> + <script type="module" src="./src/main.js">
├── phaser.js               # Phaser build (vendored, no bundler)
├── src/
│   ├── main.js             # Phaser.Game config + scene array
│   ├── assets.js           # ASSETS registry: loader-method -> key -> {key, args}
│   ├── animation.js        # ANIMATION registry: entity -> direction -> {key, texture, frames, frameRate, repeat}
│   ├── scenes/
│   │   ├── Boot.js         # minimal entry, jumps to Preloader
│   │   ├── Preloader.js    # shows progress bar, loads ASSETS, jumps to Game
│   │   ├── Game.js         # main scene -- init*() methods split responsibilities
│   │   └── GameOver.js     # end screen
│   └── gameObjects/
│       ├── Player.js       # extends Phaser.Physics.Arcade.Sprite
│       ├── Enemy.js        # extends Phaser.Physics.Arcade.Sprite
│       ├── Coin.js         # extends Phaser.Physics.Arcade.Sprite
│       └── Bomb.js         # extends Phaser.Physics.Arcade.Sprite
└── assets/                 # images, tilemaps, spritesheets
```

Pattern notes:

- **No bundler.** ES6 modules served directly by the browser. `phaser.js` must be a global `<script>` *before* `src/main.js`.
- **Registries.** `assets.js` and `animation.js` are pure data — Preloader iterates them. Add a new asset = add one entry, no loader code changes.
- **Game objects are ES6 classes** that extend `Phaser.Physics.Arcade.Sprite` and self-register with the scene.

---

## 2. The Game Config (`src/main.js`)

The single source of truth for renderer, scale, physics, and scene order.

```js
// src/main.js
import { Boot }      from './scenes/Boot.js';
import { Preloader } from './scenes/Preloader.js';
import { Game }      from './scenes/Game.js';
import { GameOver }  from './scenes/GameOver.js';

const config = {
    type: Phaser.AUTO,                         // WebGL if available, else Canvas
    width: 1280,                                // design resolution
    height: 720,
    parent: 'game-container',                   // <div id="game-container"> in index.html
    backgroundColor: '#2d3436',

    scale: {
        mode: Phaser.Scale.FIT,                 // preserve aspect ratio, fit parent
        autoCenter: Phaser.Scale.CENTER_BOTH    // center horizontally + vertically
    },

    physics: {
        default: 'arcade',                      // 'arcade' | 'impact' | 'matter'
        arcade: {
            debug: false,                       // set true to draw hitboxes + velocity vectors
            gravity: { x: 0, y: 0 }            // 0 for top-down, {y: 800} for platformer
        }
    },

    scene: [ Boot, Preloader, Game, GameOver ]  // order = render + update order
};

new Phaser.Game(config);
```

**Key fields** (full type: `Phaser.Types.Core.GameConfig`):

| Field | Purpose |
|---|---|
| `type` | `Phaser.AUTO` / `Phaser.WEBGL` / `Phaser.CANVAS` |
| `parent` | DOM id where the `<canvas>` is injected |
| `scale.mode` | `FIT` (used here), `RESIZE`, `NONE`, `ENVELOP`, `WIDTH_CONTROLS_HEIGHT`, etc. |
| `scale.autoCenter` | `CENTER_BOTH` / `CENTER_HORIZONTALLY` / `CENTER_VERTICALLY` / `NO_CENTER` |
| `physics.default` | Default physics system auto-started for each scene |
| `scene` | Class refs, plain objects, or a mix. Order matters: first scene boots. |

Other useful flags: `pixelArt: true` (crisp scaling), `roundPixels: true`, `fps: { target: 60 }`, `banner: false` (suppresses console banner), `disableContextMenu: true` (right-click).

Docs: https://docs.phaser.io/api-documentation/typedef/types-core

---

## 3. Scene Lifecycle

A scene is a class extending `Phaser.Scene`. The lifecycle methods, in order:

```
init()                    called once when scene starts; receives any data passed from scene.start(key, data)
preload()                 load assets via this.load.* -- Phaser waits for everything before calling create()
create()                  build game objects, set up physics, register input. Assets guaranteed loaded.
update(time, delta)       called every frame; delta is ms since last frame
```

Reference: https://docs.phaser.io/api-documentation/class/scene

### 3.1 The `Boot -> Preloader -> Game` pattern

This project splits bootstrap into two scenes so the progress bar can show real progress.

**`Boot.js`** — minimal, no asset loads (the loader isn't ready yet anyway). Use it to set scale, load a tiny logo, or do first-frame setup.

```js
export class Boot extends Phaser.Scene {
    constructor () { super('Boot'); }

    preload () {
        // Optional: load a tiny "preloader" asset here so it's ready for the next scene.
    }

    create () {
        this.scene.start('Preloader');
    }
}
```

**`Preloader.js`** — owns the progress bar and the asset registry. Run long loads here so the user sees feedback.

```js
import ASSETS from '../assets.js';

export class Preloader extends Phaser.Scene {
    constructor () { super('Preloader'); }

    init () {
        // draw a progress bar with the Shape API
        const cx = this.scale.width * 0.5, cy = this.scale.height * 0.5;
        this.add.rectangle(cx, cy, 468, 32).setStrokeStyle(1, 0xffffff);
        const bar = this.add.rectangle(cx - 230, cy, 4, 28, 0xffffff);

        this.load.on('progress', p => { bar.width = 4 + (460 * p); });
    }

    preload () {
        // iterate the ASSETS registry — see §4
        for (const type in ASSETS) {
            for (const key in ASSETS[type]) {
                const a = ASSETS[type][key].args.slice();
                a.unshift(ASSETS[type][key].key);
                this.load[type].apply(this.load, a);
            }
        }
    }

    create () {
        // Register global animations here so any later scene can use them
        this.scene.start('Game');
    }
}
```

**`Game.js`** — orchestrates the actual gameplay. This project breaks `create()` into a chain of `init*` methods for readability. Anything in `create()` runs exactly once; anything in `update()` runs every frame.

```js
create () {
    this.initVariables();
    this.initGameUi();
    this.initAnimations();
    this.initInput();
    this.initGroups();
    this.initMap();
    this.initPlayer();
    this.initPhysics();
}

update (time, delta) {
    if (!this.gameStarted) return;   // gate gameplay behind a "press to start" check
    this.player.update(delta);
    this.addEnemy();
}
```

`update` is called automatically; do **not** invoke it yourself. `delta` is in milliseconds — multiply by `0.001` to convert to seconds for velocity math.

---

## 4. Asset Loading — The Registry Pattern

`src/assets.js` is just data. The Preloader loops over it and dispatches to `this.load.<type>(key, ...args)`. This keeps loader code DRY when you have many assets.

```js
// src/assets.js
export default {
    'image': {                       // -> this.load.image(key, url)
        background: { key: 'background', args: ['assets/background.png'] }
    },
    'spritesheet': {                 // -> this.load.spritesheet(key, url, {frameWidth, frameHeight})
        characters: {
            key: 'characters',
            args: ['assets/characters.png', { frameWidth: 32, frameHeight: 32 }]
        }
    },
    'tilemapTiledJSON': {            // -> this.load.tilemapTiledJSON(key, url)
        map: { key: 'map', args: ['assets/tilemap.json'] }
    },
    'audio': {                       // -> this.load.audio(key, [mp3, m4a, ogg])
        score: { key: 'score', args: ['assets/score.mp3', 'assets/score.m4a', 'assets/score.ogg'] }
    }
};
```

**To add a new asset** — append one entry to the right type bucket. No Preloader code change required.

### Common loader methods

| Registry type | Loader call | Notes |
|---|---|---|
| `image` | `this.load.image(key, url)` | static image |
| `spritesheet` | `this.load.spritesheet(key, url, {frameWidth, frameHeight})` | fixed-grid sheet |
| `atlas` | `this.load.atlas(key, pngUrl, jsonUrl)` | Texture Packer / Unity / JSON Hash |
| `tilemapTiledJSON` | `this.load.tilemapTiledJSON(key, url)` | Tiled JSON export |
| `audio` | `this.load.audio(key, [...urls])` | browser picks a supported codec |
| `bitmapFont` | `this.load.bitmapFont(key, pngUrl, xmlUrl)` | |

Docs: https://docs.phaser.io/api-documentation/class/loader-loaderplugin

### Loader events

`this.load.on('progress', cb)` fires per file, `cb(progress)` where progress is `0..1`. Use it to drive a progress bar.

Other events: `filecomplete` (per file, with `key` + `type`), `complete` (queue drained), `fileprogress`. Always remove listeners if you swap scenes mid-load.

Docs: https://docs.phaser.io/api-documentation/namespace/loader-events

---

## 5. Game Objects — Class-based

Every entity in `src/gameObjects/` extends `Phaser.Physics.Arcade.Sprite` and self-registers. This is the idiomatic way to build entity classes.

```js
// src/gameObjects/Coin.js
import ASSETS from '../assets.js';

export default class Coin extends Phaser.Physics.Arcade.Sprite {
    constructor (scene, x, y) {
        // super(scene, x, y, textureKey, frameIndex)
        super(scene, x, y, ASSETS.spritesheet.tiles.key, 93);

        scene.add.existing(this);          // add to scene's display list
        scene.physics.add.existing(this);  // add an Arcade Body
    }

    collect () {
        this.scene.updateScore(10);
        this.scene.removeItem(this);
    }
}
```

Two calls are mandatory on a manually-constructed physics sprite:

1. `scene.add.existing(this)` — registers it for rendering + `update()`.
2. `scene.physics.add.existing(this)` — attaches an Arcade `Body` (accessible as `this.body`).

**Alternative one-shot:** `this.physics.add.sprite(x, y, key, frame)` does both at once but is less ergonomic when wrapping in a class.

**Static body (immovable):** use `this.physics.add.staticSprite(...)` or `this.physics.add.existing(this, true)`. Walls, floors, pickups.

### Why extend `Phaser.Physics.Arcade.Sprite`?

- The `body` is a `Phaser.Physics.Arcade.Body` you can tweak (`setVelocity`, `setAcceleration`, `setDrag`, `setGravity`, `setBounce`, `setSize`, `setOffset`, `setCollideWorldBounds`).
- Animation methods (`this.anims.play(...)`) are inherited.
- `preUpdate(time, delta)` is called per frame *before* the scene `update()` — useful for self-driven logic without coupling to the scene.

Docs: https://docs.phaser.io/api-documentation/class/physics-arcade-sprite

### Reading & writing common body properties

```js
sprite.body.setVelocity(120, -80);
sprite.body.setVelocityX(120);
sprite.body.setAcceleration(400, 0);
sprite.body.setDrag(200, 0);
sprite.body.setMaxSpeed(300);
sprite.body.setBounce(0.2, 0.2);
sprite.body.setGravity(0, 600);
sprite.body.setSize(width, height);   // hitbox
sprite.body.setOffset(x, y);          // hitbox offset from sprite top-left
sprite.body.setCollideWorldBounds(true);
```

`setSize` / `setOffset` are the most common fixes for "my hitbox is too big / off-center". The body's size is independent of the displayed frame.

### Depth (z-order)

```js
sprite.setDepth(10);  // higher = on top
```

`setDepth` triggers a sort and is cheap. Use stable tiers (background 0, world 50, entities 100, UI 1000) instead of incrementing per object.

Docs: https://docs.phaser.io/api-documentation/namespace/gameobjects-components-depth

---

## 6. Animations — The Registry Pattern

Same idea as `assets.js`. Define animation configs as data, register them once in the Preloader, play them by key anywhere.

```js
// src/animation.js
import ASSETS from './assets.js';

export default {
    player: {
        left:  { key: 'player-left',  texture: ASSETS.spritesheet.characters.key,
                 frameRate: 10, repeat: 0, config: { frames: [0, 4, 8] } },
        right: { key: 'player-right', texture: ASSETS.spritesheet.characters.key,
                 frameRate: 10, repeat: 0, config: { frames: [3, 7, 11] } },
        // ...
    }
};
```

In the scene:

```js
initAnimations () {
    for (const dir in ANIMATION.player) {
        const a = ANIMATION.player[dir];
        this.anims.create({
            key: a.key,
            frames: this.anims.generateFrameNumbers(a.texture, a.config),
            frameRate: a.frameRate,
            repeat: a.repeat          // -1 = loop forever, 0 = play once
        });
    }
}
```

`generateFrameNumbers(textureKey, { frames: [...] })` returns frame configs from explicit indexes. You can also use `{ start, end }` or `{ start, end, first, last }` for ranges.

Play on a sprite:

```js
sprite.anims.play('player-right', true);   // 2nd arg = ignoreIfPlaying
sprite.anims.stop();
sprite.anims.pause();
sprite.anims.restart();
```

**Important:** register animations once. Re-registering the same key throws or warns. If you re-enter a scene, animations persist in the global Animation Manager — don't recreate them in `create()`.

Docs: https://docs.phaser.io/phaser/concepts/animations

---

## 7. Tilemaps (Tiled JSON)

This project loads a Tiled-exported JSON map and builds two layers: a random "ground" layer and a "level" layer with spawn markers.

### 7.1 Load + create

```js
// In Preloader's preload():
this.load.tilemapTiledJSON('map', 'assets/tilemap.json');

// In Game's initMap():
this.map = this.make.tilemap({ key: 'map' });
const tileset = this.map.addTilesetImage('tiles');   // 1st arg = tileset name in Tiled

// Existing layer (named "level" in Tiled):
this.levelLayer = this.map.createLayer('level', tileset, this.mapX, this.mapY);

// Programmatic layer:
this.groundLayer = this.map.createBlankLayer('ground', tileset, this.mapX, this.mapY);
this.groundLayer.fill(0, 0, 0, this.mapWidth, this.mapHeight);
```

### 7.2 Collision

```js
// Mark tile indexes as collidable:
this.map.setCollision([45, 46, 47, 48, 53, 54, /* ... */]);

// Or per-tile in code:
this.map.setCollisionByProperty({ collides: true });   // Tiled custom property "collides"
```

Then in `update()` or a collider setup:

```js
this.physics.add.collider(player, this.levelLayer);
```

For tile-based games that don't use Arcade velocity, query tiles directly:

```js
const tile = this.levelLayer.getTileAtWorldXY(worldX, worldY, true);  // 3rd arg = non-null
if (tile && walls.indexOf(tile.index) !== -1) { /* blocked */ }
```

`getTileAt(x, y)` takes **tile** coords; `getTileAtWorldXY` takes **pixel** coords. Easy to mix up — this project's `getTileAt(x, y)` actually passes pixel coords, so be deliberate.

### 7.3 Reading + writing tiles

```js
const tile = layer.getTileAt(5, 3);
tile.index = -1;                 // empty
layer.fill(0, 0, 0, 21, 15);    // fill rect (index, x, y, w, h) in tile coords
layer.forEachTile(t => { /* ... */ });
```

`getTileAt` may return `null` for empty cells; check for it.

Docs: https://docs.phaser.io/api-documentation/namespace/tilemaps-components

---

## 8. Arcade Physics

### 8.1 Colliders vs. Overlaps

```js
// Solid collision — both bodies blocked, callbacks fire
this.physics.add.collider(spriteA, spriteB, onCollide, process, this);
this.physics.add.collider(spriteA, this.levelLayer);

// Pass-through detection — no blocking, callback fires when they touch
this.physics.add.overlap(spriteA, spriteB, onOverlap, process, this);
this.physics.add.overlap(this.player, this.enemyGroup, this.hitPlayer, null, this);
```

`process` is an optional filter callback — return `false` to skip the event for that pair. The final `this` argument binds callback context.

Either argument can be a single object, a Group, an array, or a "filter" with `children`. This project registers one overlap per group:

```js
// src/scenes/Game.js -> initPhysics()
this.physics.add.overlap(this.player, this.enemyGroup, this.hitPlayer, null, this);
this.physics.add.overlap(this.player, this.itemGroup,   this.collectItem, null, this);
```

### 8.2 Body property reference

| Property / method | Meaning |
|---|---|
| `body.velocity.x / .y` | current velocity (px/s) |
| `body.setVelocity(vx, vy)` | instant set |
| `body.setAcceleration(ax, ay)` | per-second change |
| `body.setDrag(dx, dy)` | velocity decay per second |
| `body.setMaxSpeed(n)` | cap magnitude |
| `body.setGravity(x, y)` | per-body gravity (added to world gravity) |
| `body.setBounce(bx, by)` | 0..1 restitution |
| `body.immovable = true` | static, pushes others but isn't pushed |
| `body.allowGravity = false` | opt out of world gravity |
| `body.setCollideWorldBounds(true)` | bounce off the world rect |
| `body.setSize(w, h)` / `setOffset(x, y)` | shape tweak |
| `body.enable = false` | remove from physics w/o destroying |
| `body.onWorldBounds = true` + `body.setOnWorldBounds(true)` + `world.on('worldbounds', cb)` | detect wall hits |

`setVelocity(0,0)` to stop a body. `body.stop()` is equivalent.

Docs: https://docs.phaser.io/phaser/concepts/physics/arcade

### 8.3 World vs. body gravity

World config sets a global default in the GameConfig; per-body `setGravity` *adds* to it. To opt out completely: `body.allowGravity = false`.

---

## 9. Input — Keyboard

### 9.1 Cursor keys (polling, used in this project)

```js
this.cursors = this.input.keyboard.createCursorKeys();
// cursors.up / .down / .left / .right / .space / .shift

if (this.cursors.left.isDown)  { /* ... */ }
if (this.cursors.space.isDown) { /* ... */ }
```

`isDown` is a per-frame boolean — check it inside `update()` or in your own logic. Don't use it for one-shot actions; use events instead.

### 9.2 One-shot key events

```js
// Listens to next press, then auto-removes
this.cursors.space.once('down', (key, event) => { this.startGame(); });

// Persistent
this.input.keyboard.on('keydown-SPACE', () => { /* ... */ });
this.input.keyboard.on('keydown-A',     () => { /* ... */ });
```

`keyCodes` live in `Phaser.Input.Keyboard.KeyCodes` (`UP`, `DOWN`, `LEFT`, `RIGHT`, `SPACE`, `A`..`Z`, `F1`..`F12`, etc.).

### 9.3 Adding custom keys

```js
this.keyW = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
this.keyShift = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);

this.keyW.on('down', () => { /* ... */ });
```

Docs: https://docs.phaser.io/api-documentation/class/input-keyboard-keyboardplugin

### 9.4 Hardware-key ghosting

Keyboards can't always register N keys at once. Test multi-key combos (e.g. up+left) on real hardware. Phaser has no built-in fix — if it's a real problem, add a "last pressed" buffer or rebind to a single stick/key.

---

## 10. Groups

`this.add.group()` is a container of GameObjects. Used in this project to batch-create, batch-collide, and clear enemies/items at once.

```js
this.enemyGroup = this.add.group();
this.itemGroup  = this.add.group();

// Add:
this.enemyGroup.add(new Enemy(this, x, y));

// Iterate:
this.enemyGroup.children.iterate(e => { /* ... */ return true; });

// Remove + destroy:
this.enemyGroup.remove(member, true, true);   // removeChild, destroyChild, removeFromScene
this.enemyGroup.clear(true, true);             // nuke all

// Length:
this.enemyGroup.getChildren().length
this.enemyGroup.countActive()
```

**Physics groups** give every child an Arcade body on add — preferred when the whole group collides with the world or other groups:

```js
this.enemies = this.physics.add.group();
// members are Phaser.Physics.Arcade.Image | Sprite
this.enemies.create(x, y, 'enemy');
this.physics.add.collider(player, this.enemies, onHit);
```

Docs: https://docs.phaser.io/api-documentation/class/gameobjects-group

---

## 11. Scene Management

| Method | What it does |
|---|---|
| `this.scene.start('Key', data)` | Stops current scene, starts new. Pass `data` to its `init(data)`. |
| `this.scene.launch('Key')` | Starts in parallel; current keeps running. |
| `this.scene.run('Key')` | Start *or* resume. |
| `this.scene.pause()` / `.resume()` | Pause tick without removing display list. |
| `this.scene.sleep()` / `.wake()` | Pause tick + skip render. |
| `this.scene.stop()` | Shutdown + remove. |
| `this.scene.switch('Key')` | Start new, stop all others. |
| `this.scene.setActive(bool)` / `.setVisible(bool)` | Toggle without start/stop. |

To pass data into a new scene:

```js
this.scene.start('Game', { level: 2, lives: 3 });

// In Game.js:
init (data) { this.level = data.level; this.lives = data.lives; }
```

Cross-scene globals live on the **Registry** (`this.registry`) or in a shared module. Registry values persist across scenes for the whole game.

```js
this.registry.set('highScore', 9999);
this.registry.get('highScore');
```

Docs: https://docs.phaser.io/phaser/concepts/scenes/cross-scene-communication

### Common patterns

- **Boot -> Preloader -> Main -> GameOver:** swap on user action.
- **HUD scene launched from Game:** `this.scene.launch('HUD')`, Game calls `this.scene.get('HUD').updateHealth(...)`.
- **Pause overlay:** `this.scene.pause(); this.scene.launch('PauseMenu');` Resume from menu with `this.scene.stop('PauseMenu'); this.scene.resume('Game');`.

---

## 12. Text, Shapes, and UI

```js
// Text
this.label = this.add.text(x, y, 'Score: 0', {
    fontFamily: 'Arial Black',
    fontSize: '28px',
    color: '#ffffff',
    stroke: '#000000',
    strokeThickness: 8,
    align: 'center'
}).setOrigin(0.5).setDepth(100);

// Shapes (no asset needed — useful for placeholders and UI)
this.add.rectangle(x, y, w, h, 0xffffff).setStrokeStyle(1, 0xffffff);
this.add.circle(x, y, r, 0xff0000);
this.add.line(x, y, x1, y1, x2, y2, 0x00ff00);
```

For richer UI, use the rexRainbow plugin family or roll your own. Phaser core is intentionally minimal.

`setOrigin(0.5)` centers the object on its `(x, y)` — default is top-left. Almost always what you want for text and centered sprites.

---

## 13. The Update Loop & Time-Based Movement

`update(time, delta)` is called every frame. `delta` is milliseconds since the previous frame — convert with `* 0.001` to get seconds.

### 13.1 Frame-rate independent movement

Multiply velocity by `delta / 1000` so movement speed stays constant across machines:

```js
update (time, delta) {
    const dt = delta * 0.001;             // seconds
    sprite.x += speed * dt;               // speed in px/s
    sprite.body.setVelocityX(velocity);    // Arcade Physics already handles this internally
}
```

### 13.2 The accumulator pattern (used in `Player.js` / `Enemy.js`)

Tile-based games often want a fixed number of steps per second regardless of FPS. This project accumulates `delta` and runs logic in fixed chunks:

```js
this.frameDuration = this.moveSpeed / this.mapOffset.tileSize;   // ms per tile
this.accumulator = 0;

update (delta) {
    this.accumulator += delta;
    while (this.accumulator > this.frameDuration) {
        this.accumulator -= this.frameDuration;
        this.checkInput();
        this.move();
    }
}
```

Caveat: `while` loops can spiral if `delta` is very large (alt-tab). Add a safety cap (e.g. break after N iterations).

---

## 14. Scale Manager & Responsive Design

`FIT` mode letterboxes the design resolution into the parent container, preserving aspect ratio. For fullscreen-style UI, also listen for resize:

```js
this.scale.on('resize', (gameSize, baseSize, displaySize, prevW, prevH) => {
    // reposition HUD, restart parallax, etc.
});
```

| Mode | Behaviour |
|---|---|
| `NONE` | Use design size literally. |
| `FIT` | Scale to fit parent, preserve aspect. Letterbox if needed. |
| `RESIZE` | Match parent size, can change aspect (distorts). |
| `ENVELOP` | Scale to cover parent, can crop. |

If you use `pixelArt: true`, Phaser picks integer scaling when possible (no half-pixels) — much sharper for retro games.

Docs: https://docs.phaser.io/phaser/concepts/scale-manager

---

## 15. Debugging

- **Physics debug overlay:** `physics.arcade.debug: true` (or in the config as shown in §2) draws bodies + velocity vectors. Toggle at runtime: `this.physics.world.drawDebug = !this.physics.world.drawDebug;`
- **FPS graph:** add `this.add.text(0, 0, '')` and update from `this.game.loop.actualFps` in `update()`.
- **`this.input.keyboard.on('keydown-F1', () => this.physics.world.drawDebug = !this.physics.world.drawDebug)`** is a common cheat to toggle debug.
- **Console banner suppression:** `banner: false` in config (noisy otherwise).
- **Browser DevTools Performance tab** is the best tool to find hitches — Phaser calls `requestAnimationFrame` so flame charts work normally.
- **Event leaks:** if you register `this.input.keyboard.on('keydown-...', ...)` inside a scene, remove the listener in `shutdown()` or you'll accumulate callbacks on scene re-entry.

---

## 16. Performance Tips

- **Group by texture.** Phaser batches draw calls per texture. Reuse one spritesheet rather than many small files.
- **Reuse sprites** (object pools) instead of `new` + `destroy` for short-lived particles/enemies.
- **Disable off-screen bodies** with `body.enable = false` if the world is large and physics is the bottleneck.
- **Use `setDepth` tiers** rather than re-sorting constantly.
- **Avoid `getChildren().length` in hot paths** — track counts manually.
- **Tilemap culling** is on by default. If you change tiles every frame, cache tile references.
- **Audio:** decode-on-load is default; for short SFX, use `this.sound.add(key, { volume: 0.5 })` once and `play()` repeatedly.

---

## 17. Common Pitfalls

1. **Forgetting `scene.add.existing(this)`** when extending a Sprite class manually — the sprite won't appear.
2. **Forgetting `scene.physics.add.existing(this)`** — the sprite has no body, so colliders ignore it.
3. **Creating the game before DOM ready** — Phaser handles this for you, but if you access layout before it loads, layout is 0. Listen for `this.scale.on('resize', ...)` or use `this.scale.width / height` in `create()`.
4. **Re-creating animations in `create()`** — they persist globally; recreate once in Preloader, never again.
5. **Mixing `getTileAt` and `getTileAtWorldXY`** — one is in tile coords, the other in pixels. This project has a `getTileAt(x, y)` method that actually passes pixel coords. Rename for clarity if you extend.
6. **`pixelArt: true` not set** — sprites look blurry on scaled-up canvases. Set it for pixel games.
7. **Right-click context menu** stealing focus — `disableContextMenu: true` in config.
8. **Stale `cursors.space.once`** — after the scene sleeps, the listener may fire on resume unexpectedly. Remove with `off()` if you pause/resume.
9. **Animating `this.x` directly in a physics sprite** — bypasses Arcade's velocity integration, colliders may misjudge. Either set velocity, or disable the body during scripted movement.
10. **Static vs. dynamic bodies:** a "wall" should be `static`. Dynamic bodies that never move waste cycles and confuse collision response.

---

## 18. Quick Reference: Where Things Live

| Want to... | Look in... |
|---|---|
| Add a new asset | `src/assets.js` |
| Add a new animation | `src/animation.js` + register in `Preloader.initAnimations()` (or move registration into Preloader.create) |
| Add a new game object | `src/gameObjects/<Name>.js`, extend `Phaser.Physics.Arcade.Sprite` |
| Change game size / physics | `src/main.js` |
| Add a new scene | `src/scenes/<Name>.js` + register in `src/main.js` `scene: [...]` |
| Change controls | `src/scenes/Game.js -> initInput()` |
| Spawn items/enemies | `src/scenes/Game.js -> addCoin / addBomb / addEnemy` |

---

## 19. Resources

- **Phaser official docs:** https://docs.phaser.io/
- **Phaser Labs examples:** https://labs.phaser.io/
- **API by class:** https://docs.phaser.io/api-documentation/
- **Phaser Discourse (forum):** https://phaser.discourse.group/
- **Phaser Discord:** https://discord.gg/phaser
- **Tiled map editor:** https://www.mapeditor.org/
- **Kenney.nl free assets** (used in this project): https://kenney.nl/assets
- **Phaser 3 typings (TypeScript):** https://github.com/phaserjs/phaser/tree/master/types

When debugging, prefer the official docs over blog posts — Phaser 3 has been stable since 2018 and the API rarely changes, but community snippets can lag major versions.

