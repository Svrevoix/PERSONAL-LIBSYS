<script lang="ts">
	import { onMount } from 'svelte';

	let { done }: { done: () => void } = $props();
	let canvas: HTMLCanvasElement;
	let percentage = $state(0);
	let fading = $state(false);

	onMount(() => {
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Canvas 2D context is unavailable.');
		const width = (canvas.width = Math.min(innerWidth, 900));
		const height = (canvas.height = 200);
		const source = document.createElement('canvas');
		source.width = width;
		source.height = height;
		const sourceContext = source.getContext('2d');
		if (!sourceContext) throw new Error('Canvas 2D context is unavailable.');
		sourceContext.fillStyle = '#fff';
		sourceContext.font = `700 ${Math.min(88, width / 7.5)}px Oxanium,sans-serif`;
		sourceContext.textAlign = 'center';
		sourceContext.textBaseline = 'middle';
		sourceContext.fillText('RII // ARCHIVE', width / 2, height / 2);
		const pixels = sourceContext.getImageData(0, 0, width, height).data;
		const particles: { x: number; y: number; startX: number; startY: number }[] = [];
		for (let y = 0; y < height; y += 5) {
			for (let x = 0; x < width; x += 5) {
				if (pixels[(y * width + x) * 4 + 3] > 128)
					particles.push({ x, y, startX: Math.random() * width, startY: Math.random() * height });
			}
		}
		const foreground =
			getComputedStyle(document.documentElement).getPropertyValue('--fg') || '#18181B';
		const start = performance.now();
		let raf = 0;
		let finishTimer: ReturnType<typeof setTimeout> | undefined;
		let complete = false;
		const animate = (now: number) => {
			const progress = Math.min(1, (now - start) / 2500);
			const easing = 1 - Math.pow(1 - Math.min(1, progress / 0.8), 3);
			context.clearRect(0, 0, width, height);
			context.fillStyle = foreground;
			for (const particle of particles) {
				context.fillRect(
					particle.startX + (particle.x - particle.startX) * easing,
					particle.startY + (particle.y - particle.startY) * easing,
					2.4,
					2.4
				);
			}
			percentage = Math.floor(progress * 100);
			if (progress < 1) raf = requestAnimationFrame(animate);
			else if (!complete) {
				complete = true;
				fading = true;
				finishTimer = setTimeout(done, 500);
			}
		};
		raf = requestAnimationFrame(animate);
		return () => {
			cancelAnimationFrame(raf);
			if (finishTimer) clearTimeout(finishTimer);
		};
	});
</script>

<div class="ld" class:fading>
	<div class="scan"></div>
	<canvas bind:this={canvas} style="max-width:100%"></canvas>
	<div class="mut">{String(percentage).padStart(3, '0')}%</div>
	<button class="hb" onclick={done}>[ SKIP ]</button>
</div>
