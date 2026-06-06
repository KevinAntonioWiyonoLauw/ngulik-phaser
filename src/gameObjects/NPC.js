import ASSETS from '../assets.js';

// Spritesheet: 12 frames per character (4 dirs x 3 walk). base = charIndex*12,
// down-facing idle = base+1. Excludes player(0) and enemy(48) blocks.
const NPC_CHARACTER_BASES = [12, 24, 36, 60];
const IDLE_DOWN_OFFSET = 1;

export default class NPC extends Phaser.Physics.Arcade.Sprite
{
    constructor(scene, x, y, dialogue, characterBase)
    {
        const base = (typeof characterBase === 'number')
            ? characterBase
            : Phaser.Math.RND.pick(NPC_CHARACTER_BASES);

        super(scene, x, y, ASSETS.spritesheet.characters.key, base + IDLE_DOWN_OFFSET);

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.scene = scene;
        this.characterBase = base;
        this.dialogue = dialogue && dialogue.length ? dialogue : ['...'];

        this.mapOffset = scene.getMapOffset();
        this.setPosition(
            this.mapOffset.x + (x * this.mapOffset.tileSize),
            this.mapOffset.y + (y * this.mapOffset.tileSize)
        );
        this.setDepth(95);

        if (this.body)
        {
            this.body.setImmovable(true);
            this.body.moves = false;
        }
    }

    static get characterBases ()
    {
        return NPC_CHARACTER_BASES;
    }
}
