// Keyboard, mouse and touch controls. Menus are clicked; in the race the
// mouse can also steer (hold and point) and fire items, so the game is fully
// playable with keyboard and mouse together.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.touchButtons = [];
    this.steerTarget = null;

    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
      if (!this.keys.has(key)) this.pressed.add(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    const setMouse = (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * 1280;
      this.mouse.y = ((e.clientY - rect.top) / rect.height) * 720;
    };
    canvas.addEventListener('pointermove', setMouse);
    canvas.addEventListener('pointerdown', (e) => {
      setMouse(e);
      this.mouse.down = true;
      this.mouse.clicked = true;
      if (e.pointerType === 'touch') this.touchPoint = { x: this.mouse.x, y: this.mouse.y };
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
      this.touchPoint = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  /** Call once per rendered frame after reading pressed/clicked. */
  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }

  /**
   * Driving controls for the player kart. `kartScreen` is where the kart sits
   * on screen, so holding the mouse steers toward the pointer.
   */
  driving(kartScreen) {
    let throttle = 0;
    let steer = 0;
    if (this.down('arrowup', 'w')) throttle += 1;
    if (this.down('arrowdown', 's')) throttle -= 1;
    if (this.down('arrowleft', 'a')) steer -= 1;
    if (this.down('arrowright', 'd')) steer += 1;

    if (this.mouse.down && kartScreen && !this.touchPoint) {
      const dx = this.mouse.x - kartScreen.x;
      if (Math.abs(dx) > 26) steer = Math.max(-1, Math.min(1, dx / 190));
      if (throttle === 0) throttle = 1;
    }
    if (this.touchPoint) {
      const p = this.touchPoint;
      if (p.x < 210 && p.y > 470) steer = -1;
      else if (p.x < 430 && p.y > 470) steer = 1;
      if (p.x > 1030 && p.y > 470) throttle = 1;
      else if (throttle === 0) throttle = 1;
    }

    return {
      throttle,
      steer,
      smooth: true,
      drift: this.down('shift', 'x', 'control'),
      useItem: this.wasPressed(' ', 'e', 'enter'),
    };
  }
}
