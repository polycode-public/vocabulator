/* FSRS-6, the schedule of the reviews: from ts-fsrs 6.0.1, https://github.com/open-spaced-repetition/ts-fsrs, npm package ts-fsrs,
sha512-0p24HPUDf1THvanl/pyq2p0jfst111BKl9lB9p7NiByHhwkEPtNOkBUd6YV2jxiucI8cD/X9DnrQs1PbcrOFmQ==
This file holds the model FSRS-6 alone, taken from dist/fsrs-6-CsW_0HyY.mjs and dist/schema-utils-D3LyFZWY.mjs. Two things differ from the
package: Rating is written out here, and a wrong argument throws a RangeError.
FSRS-6 and not the newer FSRS-7, because FSRS-7 keeps a third number for each step and counts parts of a day.

MIT License

Copyright (c) 2026 Open Spaced Repetition

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
const Rating = Object.freeze({ Manual: 0, Again: 1, Hard: 2, Good: 3, Easy: 4 });
function clamp(value, min, max) {
	return Math.min(Math.max(value, min), max);
}
function roundTo(num, decimals) {
	const factor = 10 ** decimals;
	return Math.round(num * factor) / factor;
}

const FSRS6_DECAY = .1542;
const FSRS6_MODEL_BOUNDS = Object.freeze({
	sMin: .001,
	sMax: 36500,
	dMin: 1,
	dMax: 10
});
const FSRS6_DEFAULT_WEIGHTS = Object.freeze([
	.212,
	1.2931,
	2.3065,
	8.2956,
	6.4133,
	.8334,
	3.0194,
	.001,
	1.8722,
	.1666,
	.796,
	1.4835,
	.0614,
	.2629,
	1.6483,
	.6014,
	1.8729,
	.5425,
	.0912,
	.0658,
	FSRS6_DECAY
]);

const computeDecayFactor = (decayOrParams) => {
	const decay = typeof decayOrParams === "number" ? -decayOrParams : -decayOrParams[20];
	const factor = Math.exp(Math.pow(decay, -1) * Math.log(.9)) - 1;
	return {
		decay,
		factor: roundTo(factor, 8)
	};
};

/**
* @see https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm#fsrs-6
*/
var FSRS6Algorithm = class {
	weights;
	enableShortTerm;
	bounds;
	decayWeight = NaN;
	decay = 0;
	factor = 0;
	forgetting_curve;
	constructor(weights, enableShortTerm, bounds) {
		this.weights = weights;
		this.enableShortTerm = enableShortTerm;
		this.bounds = bounds;
		if (!Array.isArray(weights) || weights.length !== 21) throw new RangeError(`FSRS6Algorithm requires exactly 21 weights, but received ${weights?.length}`);
		this.forgetting_curve = (elapsed_days, stability) => {
			const { decay, factor } = this.getDecayFactor();
			return roundTo(Math.pow(1 + factor * elapsed_days / stability, decay), 8);
		};
	}
	getDecayFactor() {
		const decayWeight = this.weights[20];
		if (decayWeight !== this.decayWeight) {
			const { decay, factor } = computeDecayFactor(decayWeight);
			this.decayWeight = decayWeight;
			this.decay = decay;
			this.factor = factor;
		}
		return {
			decay: this.decay,
			factor: this.factor
		};
	}
	init_stability(g) {
		return clamp(this.weights[g - 1], this.bounds.sMin, this.bounds.sMax);
	}
	init_difficulty(g) {
		const w = this.weights;
		const d = w[4] - Math.exp((g - 1) * w[5]) + 1;
		return roundTo(d, 8);
	}
	next_interval(s, desired_retention) {
		if (!Number.isFinite(desired_retention) || desired_retention <= 0 || desired_retention > 1) throw new RangeError("Desired retention rate should be in the range (0,1]");
		const { decay, factor } = this.getDecayFactor();
		return Math.max(Math.round(s / factor * (Math.pow(desired_retention, 1 / decay) - 1)), 1);
	}
	/**
	* @see https://github.com/open-spaced-repetition/fsrs4anki/issues/697
	*/
	linear_damping(delta_d, old_d) {
		return roundTo(delta_d * (10 - old_d) / 9, 8);
	}
	next_difficulty(d, g) {
		const delta_d = -this.weights[6] * (g - 3);
		const next_d = d + this.linear_damping(delta_d, d);
		return clamp(this.mean_reversion(this.init_difficulty(Rating.Easy), next_d), 1, 10);
	}
	mean_reversion(init, current) {
		const w = this.weights;
		return roundTo(w[7] * init + (1 - w[7]) * current, 8);
	}
	next_recall_stability(d, s, r, g) {
		const w = this.weights;
		const hard_penalty = Rating.Hard === g ? w[15] : 1;
		const easy_bound = Rating.Easy === g ? w[16] : 1;
		return roundTo(clamp(s * (1 + Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - r) * w[10]) - 1) * hard_penalty * easy_bound), this.bounds.sMin, this.bounds.sMax), 8);
	}
	next_forget_stability(d, s, r) {
		const w = this.weights;
		return roundTo(clamp(w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14]), this.bounds.sMin, this.bounds.sMax), 8);
	}
	next_short_term_stability(s, g) {
		const w = this.weights;
		const sinc = Math.pow(s, -w[19]) * Math.exp(w[17] * (g - 3 + w[18]));
		const maskedSinc = g >= Rating.Hard ? Math.max(sinc, 1) : sinc;
		return roundTo(clamp(s * maskedSinc, this.bounds.sMin, this.bounds.sMax), 8);
	}
	next_state(memory_state, t, g, r) {
		const { difficulty: d, stability: s } = memory_state ?? {
			difficulty: 0,
			stability: 0
		};
		if (t < 0) throw new RangeError(`Invalid delta_t "${t}"`);
		if (g < 0 || g > 4) throw new RangeError(`Invalid grade "${g}"`);
		if (g === Rating.Manual) return {
			difficulty: d,
			stability: s
		};
		const grade = g;
		if (d === 0 && s === 0) return {
			difficulty: clamp(this.init_difficulty(grade), 1, 10),
			stability: this.init_stability(grade)
		};
		if (d < 1 || s < this.bounds.sMin) throw new RangeError(`Invalid memory state { difficulty: ${d}, stability: ${s} }`);
		const w = this.weights;
		r = typeof r === "number" ? r : this.forgetting_curve(t, s);
		let new_s;
		if (t === 0 && this.enableShortTerm) new_s = this.next_short_term_stability(s, grade);
		else if (g === 1) {
			const s_after_fail = this.next_forget_stability(d, s, r);
			let [w_17, w_18] = [0, 0];
			if (this.enableShortTerm) {
				w_17 = w[17];
				w_18 = w[18];
			}
			const next_s_min = s / Math.exp(w_17 * w_18);
			new_s = clamp(roundTo(next_s_min, 8), this.bounds.sMin, s_after_fail);
		} else new_s = this.next_recall_stability(d, s, r, grade);
		return {
			difficulty: this.next_difficulty(d, grade),
			stability: new_s
		};
	}
};

export { FSRS6Algorithm, FSRS6_DEFAULT_WEIGHTS, FSRS6_MODEL_BOUNDS, Rating };
