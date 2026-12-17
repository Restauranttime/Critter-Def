export class Post { constructor(engine, sky) { this.engine = engine; } render() { this.engine.renderer.render(this.engine.scene, this.engine.camera); } }
