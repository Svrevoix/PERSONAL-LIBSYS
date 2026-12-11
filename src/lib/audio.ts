type Sound = 'tick' | 'thud' | 'rustle' | 'click' | 'shimmer' | 'whirr';
type AudioWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };

class ArchiveAudio {
	private context: AudioContext | null = null;
	on = true;
	private nodes: (AudioBufferSourceNode | OscillatorNode)[] = [];
	private intervals: ReturnType<typeof setInterval>[] = [];

	private ctx() {
		if (typeof window === 'undefined') return null;
		if (!this.context) {
			const Constructor = window.AudioContext || (window as AudioWindow).webkitAudioContext;
			if (Constructor) this.context = new Constructor();
		}
		if (this.context?.state === 'suspended') void this.context.resume();
		return this.context;
	}

	private noise(duration: number) {
		const context = this.context;
		if (!context) return null;
		const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
		const values = buffer.getChannelData(0);
		for (let i = 0; i < values.length; i++) values[i] = Math.random() * 2 - 1;
		const source = context.createBufferSource();
		source.buffer = buffer;
		return source;
	}

	private envelope(gain: GainNode, time: number, attack: number, peak: number, end: number) {
		gain.gain.setValueAtTime(0.0001, time);
		gain.gain.exponentialRampToValueAtTime(peak, time + attack);
		gain.gain.exponentialRampToValueAtTime(0.0001, time + end);
	}

	play(kind: Sound) {
		if (!this.on) return;
		const context = this.ctx();
		if (!context) return;
		const time = context.currentTime;
		const output = context.destination;
		if (kind === 'tick' || kind === 'click') {
			const oscillator = context.createOscillator();
			const gain = context.createGain();
			oscillator.type = 'square';
			oscillator.frequency.setValueAtTime(kind === 'tick' ? 1900 : 260, time);
			oscillator.frequency.exponentialRampToValueAtTime(
				kind === 'tick' ? 900 : 70,
				time + (kind === 'tick' ? 0.03 : 0.05)
			);
			this.envelope(
				gain,
				time,
				0.002,
				kind === 'tick' ? 0.04 : 0.12,
				kind === 'tick' ? 0.05 : 0.07
			);
			oscillator.connect(gain).connect(output);
			oscillator.start(time);
			oscillator.stop(time + 0.08);
			if (kind === 'click') this.playNoiseClick(context, time, output);
		} else if (kind === 'thud') {
			const oscillator = context.createOscillator();
			const gain = context.createGain();
			oscillator.frequency.setValueAtTime(110, time);
			oscillator.frequency.exponentialRampToValueAtTime(40, time + 0.35);
			this.envelope(gain, time, 0.005, 0.5, 0.5);
			oscillator.connect(gain).connect(output);
			oscillator.start(time);
			oscillator.stop(time + 0.55);
			const source = this.noise(0.3);
			if (source) {
				const filter = context.createBiquadFilter();
				const noiseGain = context.createGain();
				filter.type = 'lowpass';
				filter.frequency.value = 700;
				this.envelope(noiseGain, time, 0.005, 0.3, 0.3);
				source.connect(filter).connect(noiseGain).connect(output);
				source.start(time);
			}
		} else if (kind === 'rustle') {
			const source = this.noise(0.35);
			if (source) {
				const filter = context.createBiquadFilter();
				const gain = context.createGain();
				filter.type = 'bandpass';
				filter.frequency.setValueAtTime(2500, time);
				filter.frequency.linearRampToValueAtTime(5000, time + 0.3);
				filter.Q.value = 0.8;
				this.envelope(gain, time, 0.08, 0.12, 0.35);
				source.connect(filter).connect(gain).connect(output);
				source.start(time);
			}
		} else if (kind === 'shimmer') {
			[1200, 1800, 2700, 3600].forEach((frequency, index) => {
				const oscillator = context.createOscillator();
				const gain = context.createGain();
				oscillator.type = 'sine';
				oscillator.frequency.setValueAtTime(frequency, time + index * 0.06);
				oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.5, time + 1.2);
				this.envelope(gain, time + index * 0.06, 0.1, 0.03, 1.3);
				oscillator.connect(gain).connect(output);
				oscillator.start(time + index * 0.06);
				oscillator.stop(time + 1.5);
			});
			const source = this.noise(1);
			if (source) {
				const filter = context.createBiquadFilter();
				const gain = context.createGain();
				filter.type = 'bandpass';
				filter.frequency.setValueAtTime(400, time);
				filter.frequency.exponentialRampToValueAtTime(4000, time + 0.9);
				this.envelope(gain, time, 0.4, 0.1, 1);
				source.connect(filter).connect(gain).connect(output);
				source.start(time);
			}
		} else if (kind === 'whirr') {
			const oscillator = context.createOscillator();
			const lfo = context.createOscillator();
			const lfoGain = context.createGain();
			const gain = context.createGain();
			oscillator.type = 'sawtooth';
			oscillator.frequency.setValueAtTime(50, time);
			oscillator.frequency.linearRampToValueAtTime(95, time + 0.9);
			lfo.frequency.value = 24;
			lfoGain.gain.value = 0.02;
			lfo.connect(lfoGain).connect(gain.gain);
			this.envelope(gain, time, 0.15, 0.05, 1.1);
			oscillator.connect(gain).connect(output);
			oscillator.start(time);
			lfo.start(time);
			oscillator.stop(time + 1.2);
			lfo.stop(time + 1.2);
		}
	}

	private playNoiseClick(context: AudioContext, time: number, output: AudioNode) {
		const source = this.noise(0.05);
		if (!source) return;
		const gain = context.createGain();
		this.envelope(gain, time, 0.002, 0.1, 0.05);
		source.connect(gain).connect(output);
		source.start(time);
	}

	stop() {
		this.nodes.forEach((node) => {
			try {
				node.stop();
			} catch {
				// Nodes may have naturally ended before cleanup.
			}
		});
		this.intervals.forEach(clearInterval);
		this.nodes = [];
		this.intervals = [];
	}

	ambience(vibe: string) {
		this.stop();
		const context = this.ctx();
		if (!context || !this.on) return;
		const addNoise = (type: BiquadFilterType, frequency: number, volume: number) => {
			const source = this.noise(3);
			if (!source) return;
			const filter = context.createBiquadFilter();
			const gain = context.createGain();
			source.loop = true;
			filter.type = type;
			filter.frequency.value = frequency;
			gain.gain.value = volume;
			source.connect(filter).connect(gain).connect(context.destination);
			source.start();
			this.nodes.push(source);
		};
		const addTone = (frequency: number, volume: number) => {
			const oscillator = context.createOscillator();
			const gain = context.createGain();
			oscillator.frequency.value = frequency;
			gain.gain.value = volume;
			oscillator.connect(gain).connect(context.destination);
			oscillator.start();
			this.nodes.push(oscillator);
		};
		const pulse = (frequency: number, duration: number, volume: number) => {
			if (!this.on) return;
			const time = context.currentTime;
			const oscillator = context.createOscillator();
			const gain = context.createGain();
			oscillator.frequency.value = frequency;
			this.envelope(gain, time, 0.01, volume, duration);
			oscillator.connect(gain).connect(context.destination);
			oscillator.start(time);
			oscillator.stop(time + duration + 0.05);
		};
		if (vibe === 'pulse') {
			addNoise('highpass', 2500, 0.02);
			this.intervals.push(
				setInterval(() => {
					pulse(55, 0.25, 0.12);
					setTimeout(() => pulse(48, 0.25, 0.09), 220);
				}, 1100)
			);
		} else if (vibe === 'steel') {
			addTone(60, 0.015);
			addTone(120, 0.008);
			this.intervals.push(setInterval(() => pulse(1800, 0.5, 0.02), 4200));
		} else addNoise('lowpass', 350, 0.05);
	}
}

export const audio = new ArchiveAudio();
