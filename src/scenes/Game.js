/*
* Asset from: https://kenney.nl/assets/pixel-platformer
*/
import ASSETS from '../assets.js';
import ANIMATION from '../animation.js';
import Player from '../gameObjects/Player.js';
import Enemy from '../gameObjects/Enemy.js';
import Coin from '../gameObjects/Coin.js';
import Bomb from '../gameObjects/Bomb.js';
import NPC from '../gameObjects/NPC.js';
import DialogueBox from '../gameObjects/DialogueBox.js';

const NPC_DIALOGUES = [
    {
        name: 'Villager',
        pages: [
            'Oh, hello traveler! Welcome to our little pixel world.',
            'Be careful out there. Strange creatures have been roaming around lately.'
        ]
    },
    {
        name: 'Merchant',
        pages: [
            'Looking for treasure? Coins are scattered all across this land.',
            'Collect them all and you might just become a legend!'
        ]
    },
    {
        name: 'Old Sage',
        pages: [
            'The path you walk is yours alone to choose.',
            'Press E to speak, click the screen to continue. Simple, yes?'
        ]
    },
    {
        name: 'Guard',
        pages: [
            'Halt! ...Just kidding. Nothing much happens around here.',
            'Enjoy the event and have fun exploring!'
        ]
    }
];

export class Game extends Phaser.Scene
{
    constructor()
    {
        super('Game');
    }

    create ()
    {
        this.initVariables();
        this.initGameUi();
        this.initAnimations();
        this.initInput();
        this.initGroups();
        this.initMap();
        this.initPlayer();
        this.initNPCs();
        this.initDialogue();
        this.initPhysics();
    }

    update (time, delta)
    {
        if (!this.gameStarted) return;

        if (this.dialogueBox.isOpen)
        {
            this.handleDialogueInput();
            return;
        }

        this.player.update(delta);
        this.addEnemy();
        this.updateInteraction();
    }

    initVariables ()
    {
        this.gameStarted = false;
        this.score = 0;
        this.centreX = this.scale.width * 0.5;
        this.centreY = this.scale.height * 0.5;

        this.spawnCounterEnemy = 0;
        this.spawnRateEnemy = 3 * 60;

        this.tileIds = {
            player: 96,
            enemy: 95,
            coin: 94,
            bomb: 106,
            walls: [ 45, 46, 47, 48, 53, 54, 55, 56, 57, 58, 59, 60, 65, 66, 67, 68, 69, 70, 71, 72, 77, 78, 79, 80, 81, 82, 83, 84 ]
        }

        this.playerStart = { x: 0, y: 0 };
        this.enemyStart = { x: 0, y: 0 };

        this.npcStarts = [];
        this.activeNPC = null;

        // used to generate random background image
        this.tiles = [ 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 3, 44 ];
        this.tileSize = 32; // width and height of a tile in pixels
        this.halfTileSize = this.tileSize * 0.5; // width and height of a tile in pixels

        this.interactRange = this.tileSize * 1.4;

        this.mapHeight = 15; // height of the tile map (in tiles)
        this.mapWidth = 21; // width of the tile map (in tiles)
        this.mapX = this.centreX - (this.mapWidth * this.tileSize * 0.5); // x position of the top-left corner of the tile map
        this.mapY = this.centreY - (this.mapHeight * this.tileSize * 0.5); // y position of the top-left corner of the tile map

        this.map; // rference to tile map
        this.groundLayer; // used to create background layer of tile map
        this.levelLayer; // reference to level layer of tile map
    }

    initGameUi ()
    {
        // Create tutorial text
        this.tutorialText = this.add.text(this.centreX, this.centreY, 'Arrow keys to move!\nWalk up to people and press E to talk\nPress Spacebar to Start', {
            fontFamily: 'Arial Black', fontSize: 42, color: '#ffffff',
            stroke: '#000000', strokeThickness: 8,
            align: 'center'
        })
            .setOrigin(0.5)
            .setDepth(100);

        // Create score text
        this.scoreText = this.add.text(20, 20, 'Score: 0', {
            fontFamily: 'Arial Black', fontSize: 28, color: '#ffffff',
            stroke: '#000000', strokeThickness: 8,
        })
            .setDepth(100);

        // Create game over text
        this.gameOverText = this.add.text(this.scale.width * 0.5, this.scale.height * 0.5, 'Game Over', {
            fontFamily: 'Arial Black', fontSize: 64, color: '#ffffff',
            stroke: '#000000', strokeThickness: 8,
            align: 'center'
        })
            .setOrigin(0.5)
            .setDepth(100)
            .setVisible(false);
    }

    initAnimations ()
    {
        const playerAnimations = ANIMATION.player;
        for (const key in playerAnimations)
        {
            const animation = playerAnimations[ key ];

            this.anims.create({
                key: animation.key,
                frames: this.anims.generateFrameNumbers(animation.texture, animation.config),
                frameRate: animation.frameRate,
                repeat: animation.repeat
            });
        };

        const enemyAnimations = ANIMATION.enemy;
        for (const key in enemyAnimations)
        {
            const animation = enemyAnimations[ key ];

            this.anims.create({
                key: animation.key,
                frames: this.anims.generateFrameNumbers(animation.texture, animation.config),
                frameRate: animation.frameRate,
                repeat: animation.repeat
            });
        };
    }

    initGroups ()
    {
        this.enemyGroup = this.add.group();
        this.itemGroup = this.add.group();
    }

    initPhysics ()
    {
        this.physics.add.overlap(this.player, this.enemyGroup, this.hitPlayer, null, this);
        this.physics.add.overlap(this.player, this.itemGroup, this.collectItem, null, this);
    }

    initPlayer ()
    {
        this.player = new Player(this, this.playerStart.x, this.playerStart.y);
    }

    initNPCs ()
    {
        this.npcGroup = this.add.group();

        const bases = Phaser.Utils.Array.Shuffle(NPC.characterBases.slice());
        const spawns = this.npcStarts.length ? this.npcStarts : this.findNPCSpawns(NPC_DIALOGUES.length);

        spawns.forEach((pos, i) =>
        {
            const data = NPC_DIALOGUES[i % NPC_DIALOGUES.length];
            const base = bases[i % bases.length];
            const npc = new NPC(this, pos.x, pos.y, data.pages, base);
            npc.speakerName = data.name;
            this.npcGroup.add(npc);
        });
    }

    findNPCSpawns (count)
    {
        const spawns = [];
        const tried = {};
        let attempts = 0;

        while (spawns.length < count && attempts < 500)
        {
            attempts++;
            const x = Phaser.Math.Between(1, this.mapWidth - 2);
            const y = Phaser.Math.Between(1, this.mapHeight - 2);
            const key = `${x},${y}`;
            if (tried[key]) continue;
            tried[key] = true;

            const worldX = this.mapX + this.halfTileSize + (x * this.tileSize);
            const worldY = this.mapY + this.halfTileSize + (y * this.tileSize);
            const isWall = this.getTileAt(worldX, worldY);
            const isPlayer = (x === this.playerStart.x && y === this.playerStart.y);

            if (isWall === -1 && !isPlayer) spawns.push({ x, y });
        }

        return spawns;
    }

    initDialogue ()
    {
        this.dialogueBox = new DialogueBox(this);

        this.interactPrompt = this.add.container(0, 0).setDepth(800).setVisible(false);
        const promptBg = this.add.rectangle(0, 0, 150, 44, 0x101820, 0.92)
            .setStrokeStyle(3, 0xffd34d, 0.95);
        const promptLabel = this.add.text(0, 0, 'E  Talk', {
            fontFamily: 'Arial Black', fontSize: 22, color: '#ffd34d'
        }).setOrigin(0.5);
        this.interactPrompt.add([promptBg, promptLabel]);

        this.interactPrompt.setSize(150, 44);
        this.interactPrompt.setInteractive();
        this.interactPrompt.on('pointerdown', () => this.tryInteract());
    }

    updateInteraction ()
    {
        const nearest = this.getNearestNPC();
        this.activeNPC = nearest;

        if (nearest)
        {
            this.interactPrompt.setVisible(true);
            this.interactPrompt.setPosition(nearest.x, nearest.y - this.tileSize);
        }
        else
        {
            this.interactPrompt.setVisible(false);
        }

        if (Phaser.Input.Keyboard.JustDown(this.interactKey))
        {
            this.tryInteract();
        }
    }

    getNearestNPC ()
    {
        let nearest = null;
        let nearestDist = this.interactRange;

        this.npcGroup.getChildren().forEach((npc) =>
        {
            const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, npc.x, npc.y);
            if (dist <= nearestDist)
            {
                nearestDist = dist;
                nearest = npc;
            }
        });

        return nearest;
    }

    tryInteract ()
    {
        if (this.dialogueBox.isOpen || !this.activeNPC) return;

        const npc = this.activeNPC;
        this.interactPrompt.setVisible(false);
        this.dialogueBox.open(npc.speakerName, npc.dialogue);
    }

    handleDialogueInput ()
    {
        const advanceKey = Phaser.Input.Keyboard.JustDown(this.interactKey)
            || Phaser.Input.Keyboard.JustDown(this.cursors.space);

        if (advanceKey)
        {
            this.dialogueBox.advance();
        }
    }

    initInput ()
    {
        this.cursors = this.input.keyboard.createCursorKeys();
        this.interactKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);

        // check for spacebar press only once
        this.cursors.space.once('down', (key, event) =>
        {
            this.startGame();
        });
    }

    // create tile map data
    initMap ()
    {
        const mapData = [];

        for (let y = 0; y < this.mapHeight; y++)
        {
            const row = [];

            for (let x = 0; x < this.mapWidth; x++)
            {
                // randomly choose a tile id from this.tiles
                // weightedPick favours items earlier in the array
                const tileIndex = Phaser.Math.RND.weightedPick(this.tiles);

                row.push(tileIndex);
            }

            mapData.push(row);
        }
        this.map = this.make.tilemap({ key: ASSETS.tilemapTiledJSON.map.key });
        this.map.setCollision(this.tileIds.walls);
        const tileset = this.map.addTilesetImage(ASSETS.spritesheet.tiles.key);

        // create background layer
        this.groundLayer = this.map.createBlankLayer('ground', tileset, this.mapX, this.mapY);
        this.groundLayer.fill(0, 0, 0, this.mapWidth, this.mapHeight);
        // loop through map from bottom to top row
        for (let y = 0; y < this.mapHeight; y++)
        {
            // loop through map from left to right column
            for (let x = 0; x < this.mapWidth; x++)
            {
                const tile = this.groundLayer.getTileAt(x, y);
                tile.index = Phaser.Math.RND.weightedPick(this.tiles);
            }
        }

        // create level layer to show game level elements
        this.levelLayer = this.map.createLayer('level', tileset, this.mapX, this.mapY);
        // loop through map from bottom to top row
        for (let y = 0; y < this.mapHeight; y++)
        {
            // loop through map from left to right column
            for (let x = 0; x < this.mapWidth; x++)
            {
                const tile = this.levelLayer.getTileAt(x, y);
                if (!tile) continue

                if (tile.index === this.tileIds.player)
                {
                    tile.index = -1;
                    this.playerStart.x = x;
                    this.playerStart.y = y;
                }
                else if (tile.index === this.tileIds.enemy)
                {
                    tile.index = -1;
                    this.enemyStart.x = x;
                    this.enemyStart.y = y;
                }
                else if (tile.index === this.tileIds.coin)
                {
                    tile.index = -1;
                    this.addCoin(x, y);
                }
                else if (tile.index === this.tileIds.bomb)
                {
                    tile.index = -1;
                    this.addBomb(x, y);
                }
            }
        }
    }

    startGame ()
    {
        this.gameStarted = true;
        this.tutorialText.setVisible(false);
    }

    addEnemy ()
    {
        // spawn enemy every 3 seconds
        if (this.spawnCounterEnemy-- > 0) return;
        this.spawnCounterEnemy = this.spawnRateEnemy;

        const enemy = new Enemy(this, this.enemyStart.x, this.enemyStart.y);
        this.enemyGroup.add(enemy);
    }

    addCoin (x, y)
    {
        this.itemGroup.add(new Coin(this, x, y));
    }

    removeItem (item)
    {
        this.itemGroup.remove(item, true, true);

        // check if all items have been collected
        if (this.itemGroup.getChildren().length === 0)
        {
            this.GameOver();
        }
    }

    addBomb (x, y)
    {
        this.itemGroup.add(new Bomb(this, x, y));
    }

    destroyEnemies ()
    {
        this.updateScore(100 * this.enemyGroup.getChildren().length);
        this.enemyGroup.clear(true, true);
    }

    hitPlayer (player, obstacle)
    {
        player.hit();

        this.GameOver();
    }

    collectItem (player, item)
    {
        item.collect();
    }

    updateScore (points)
    {
        this.score += points;
        this.scoreText.setText(`Score: ${this.score}`);
    }

    getMapOffset ()
    {
        return {
            x: this.mapX + this.halfTileSize,
            y: this.mapY + this.halfTileSize,
            width: this.mapWidth,
            height: this.mapHeight,
            tileSize: this.tileSize
        }
    }

    getTileAt (x, y)
    {
        const tile = this.levelLayer.getTileAtWorldXY(x, y, true);
        return tile ? this.tileIds.walls.indexOf(tile.index) : -1;
    }

    GameOver ()
    {
        this.gameStarted = false;
        this.gameOverText.setVisible(true);
    }
}
