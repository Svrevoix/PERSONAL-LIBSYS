<script lang="ts">
	import { onMount } from 'svelte';

	let canvas: HTMLCanvasElement;
	let telemetry: HTMLDivElement;

	onMount(() => {
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Canvas 2D context is unavailable.');
		const grid = 22;
		const radius = 150;
		const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let width = 0;
		let height = 0;
		let mouseX = -999;
		let mouseY = -999;
		const smooth = { x: 0, y: 0 };
		let ripples: { x: number; y: number; time: number }[] = [];
		let accent = '#71717A';
		let tint = '#71717A';
		let frame = 0;
		let raf = 0;
		let observer: MutationObserver | undefined;

		const draw = () => {
			context.clearRect(0, 0, width, height);
			const now = performance.now();
			const dark = document.documentElement.dataset.p === 'dark';
			if (reducedMotion || frame++ % 10 === 0) {
				const styles = getComputedStyle(document.documentElement);
				accent = styles.getPropertyValue('--accent').trim() || '#71717A';
				tint = styles.getPropertyValue('--tint').trim() || '#71717A';
			}
			smooth.x += (mouseX - smooth.x) * 0.2;
			smooth.y += (mouseY - smooth.y) * 0.2;
			if (!reducedMotion && mouseX > -900) {
				const gradient = context.createRadialGradient(
					smooth.x,
					smooth.y,
					0,
					smooth.x,
					smooth.y,
					radius * 1.6
				);
				gradient.addColorStop(0, accent);
				gradient.addColorStop(1, 'transparent');
				context.globalAlpha = dark ? 0.16 : 0.12;
				context.fillStyle = gradient;
				context.fillRect(
					smooth.x - radius * 1.6,
					smooth.y - radius * 1.6,
					radius * 3.2,
					radius * 3.2
				);
			}
			ripples = ripples.filter((ripple) => now - ripple.time < 1500);
			const columns = Math.ceil(width / grid) + 1;
			const rows = Math.ceil(height / grid) + 1;
			const forces = new Float32Array(columns * rows);
			for (let row = 0; row < rows; row++) {
				for (let column = 0; column < columns; column++) {
					const x = column * grid;
					const y = row * grid;
					let force = 0;
					if (!reducedMotion) {
						const distance = Math.hypot(x - smooth.x, y - smooth.y);
						if (distance < radius) force = 1 - distance / radius;
						for (const ripple of ripples) {
							const age = (now - ripple.time) / 1500;
							const delta = Math.abs(
								Math.hypot(x - ripple.x, y - ripple.y) - age * Math.max(width, height) * 0.55
							);
							if (delta < 26) force = Math.max(force, (1 - delta / 26) * (1 - age));
						}
					}
					forces[row * columns + column] = force;
					const size = 1.5 + force * 2.2;
					context.globalAlpha = Math.min(1, (dark ? 0.34 : 0.4) + force * 0.65);
					context.fillStyle = force > 0.55 ? (dark ? '#fff' : tint) : accent;
					context.fillRect(x - size / 2, y - size / 2, size, size);
				}
			}
			context.strokeStyle = accent;
			context.lineWidth = 0.5;
			for (let row = 0; row < rows; row++) {
				for (let column = 0; column < columns; column++) {
					const index = row * columns + column;
					const force = forces[index];
					if (force <= 0.12) continue;
					if (column + 1 < columns && forces[index + 1] > 0.12) {
						context.globalAlpha = 0.5 * Math.min(force, forces[index + 1]);
						context.beginPath();
						context.moveTo(column * grid, row * grid);
						context.lineTo((column + 1) * grid, row * grid);
						context.stroke();
					}
					if (row + 1 < rows && forces[index + columns] > 0.12) {
						context.globalAlpha = 0.5 * Math.min(force, forces[index + columns]);
						context.beginPath();
						context.moveTo(column * grid, row * grid);
						context.lineTo(column * grid, (row + 1) * grid);
						context.stroke();
					}
				}
			}
			context.lineWidth = 1;
			for (const ripple of ripples) {
				const age = (now - ripple.time) / 1500;
				context.globalAlpha = (1 - age) * 0.5;
				context.beginPath();
				context.arc(ripple.x, ripple.y, age * Math.max(width, height) * 0.55, 0, Math.PI * 2);
				context.stroke();
			}
			context.globalAlpha = 1;
		};
		const resize = () => {
			const dpr = Math.min(2, devicePixelRatio || 1);
			width = innerWidth;
			height = innerHeight;
			canvas.width = width * dpr;
			canvas.height = height * dpr;
			context.setTransform(dpr, 0, 0, dpr, 0, 0);
			if (reducedMotion) draw();
		};
		const move = (event: PointerEvent) => {
			if (mouseX < -900) {
				smooth.x = event.clientX;
				smooth.y = event.clientY;
			}
			mouseX = event.clientX;
			mouseY = event.clientY;
		};
		const click = (event: PointerEvent) => {
			if (!reducedMotion)
				ripples.push({ x: event.clientX, y: event.clientY, time: performance.now() });
			telemetry.textContent = `GRID // X:${String(Math.round(event.clientX)).padStart(4, '0')} Y:${String(Math.round(event.clientY)).padStart(4, '0')}`;
		};
		const animate = () => {
			draw();
			raf = requestAnimationFrame(animate);
		};

		resize();
		addEventListener('resize', resize);
		addEventListener('pointermove', move);
		addEventListener('pointerdown', click);
		if (reducedMotion) {
			observer = new MutationObserver(() => setTimeout(draw, 60));
			observer.observe(document.documentElement, { attributes: true });
		} else raf = requestAnimationFrame(animate);
		return () => {
			cancelAnimationFrame(raf);
			observer?.disconnect();
			removeEventListener('resize', resize);
			removeEventListener('pointermove', move);
			removeEventListener('pointerdown', click);
		};
	});
</script>

<canvas bind:this={canvas} class="radar-canvas"></canvas>
<div class="tm" bind:this={telemetry}>GRID // X:0000 Y:0000</div>
