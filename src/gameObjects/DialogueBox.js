export default class DialogueBox
{
    constructor(scene)
    {
        this.scene = scene;
        this.isOpen = false;
        this.pages = [];
        this.pageIndex = 0;
        this.speakerName = '';
        this.onComplete = null;

        const width = scene.scale.width;
        const height = scene.scale.height;

        this.overlay = scene.add.rectangle(0, 0, width, height, 0x000000, 0.65)
            .setOrigin(0, 0)
            .setDepth(900)
            .setScrollFactor(0)
            .setVisible(false);

        const boxHeight = 220;
        const boxMargin = 40;
        const boxY = height - boxHeight - boxMargin;
        const boxWidth = width - (boxMargin * 2);

        this.panel = scene.add.rectangle(boxMargin, boxY, boxWidth, boxHeight, 0x101820, 0.96)
            .setOrigin(0, 0)
            .setStrokeStyle(4, 0xffffff, 0.9)
            .setDepth(901)
            .setScrollFactor(0)
            .setVisible(false);

        this.nameText = scene.add.text(boxMargin + 30, boxY + 20, '', {
            fontFamily: 'Arial Black', fontSize: 26, color: '#ffd34d',
            stroke: '#000000', strokeThickness: 5
        }).setDepth(902).setScrollFactor(0).setVisible(false);

        this.bodyText = scene.add.text(boxMargin + 30, boxY + 64, '', {
            fontFamily: 'Arial', fontSize: 24, color: '#ffffff',
            stroke: '#000000', strokeThickness: 3,
            wordWrap: { width: boxWidth - 60 },
            lineSpacing: 6
        }).setDepth(902).setScrollFactor(0).setVisible(false);

        this.hintText = scene.add.text(width - boxMargin - 30, boxY + boxHeight - 28, '', {
            fontFamily: 'Arial', fontSize: 18, color: '#9fb3c8'
        }).setOrigin(1, 0.5).setDepth(902).setScrollFactor(0).setVisible(false);

        this.overlay.setInteractive();
        this.overlay.on('pointerdown', () => this.advance());

        scene.events.on('shutdown', this.destroy, this);
    }

    open (speakerName, pages, onComplete)
    {
        this.speakerName = speakerName || '';
        this.pages = Array.isArray(pages) ? pages : [String(pages)];
        this.pageIndex = 0;
        this.onComplete = onComplete || null;
        this.isOpen = true;

        this.setVisible(true);
        this.render();
    }

    advance ()
    {
        if (!this.isOpen) return;

        this.pageIndex++;
        if (this.pageIndex >= this.pages.length)
        {
            this.close();
            return;
        }
        this.render();
    }

    render ()
    {
        this.nameText.setText(this.speakerName);
        this.bodyText.setText(this.pages[this.pageIndex]);

        const isLast = this.pageIndex >= this.pages.length - 1;
        this.hintText.setText(isLast ? 'Click / Space to close' : 'Click / Space to continue');
    }

    close ()
    {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.setVisible(false);

        const cb = this.onComplete;
        this.onComplete = null;
        if (cb) cb();
    }

    setVisible (visible)
    {
        this.overlay.setVisible(visible);
        this.panel.setVisible(visible);
        this.nameText.setVisible(visible);
        this.bodyText.setVisible(visible);
        this.hintText.setVisible(visible);
    }

    destroy ()
    {
        this.overlay.destroy();
        this.panel.destroy();
        this.nameText.destroy();
        this.bodyText.destroy();
        this.hintText.destroy();
    }
}
