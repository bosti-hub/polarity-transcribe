//! Making a quote fragment as clear as the recording allows, before it is saved or its voice is
//! disguised: the microphone that hears the speaker best, and less of the room's steady noise.

use rustfft::{num_complex::Complex, FftPlanner};

const RATE: usize = 16_000;

/// How far the noise under a disguised quote goes down at most (dB).
pub const QUOTE_NOISE: f64 = 10.0;

/// Two microphones as one. Simply added up, a voice that reaches one a fraction of a millisecond
/// after the other sounds hollow. So per second of sound they are lined up first: what both hear
/// (the speaker) adds up, and what each hears for itself (its noise, the echo of the room) does
/// not. When they do not hear the same, as with a microphone per person in an online call, the
/// one in which nobody speaks is turned down; one that holds speech itself never is, or a "yes" of
/// the listener would take words out of the quote.
pub fn one_microphone(left: &[f32], right: &[f32]) -> Vec<f32> {
    let n = left.len().min(right.len());
    let (left, right) = (&left[..n], &right[..n]);
    if left == right || n < 2 {
        return left.to_vec();
    }
    const WINDOW: usize = RATE;
    const STEP: usize = RATE / 2;
    /// 10 ms: more than three metres of difference between the two distances.
    const LAGS: isize = 160;
    /// From this much agreement on, they hear the same.
    const SAME: f64 = 0.25;
    // Without the rumble: that is much the same at every lag, and a bump on the table is no speech.
    let sharp = |x: &[f32]| -> Vec<f32> { (0..n).map(|i| x[i] - if i > 0 { 0.95 * x[i - 1] } else { 0.0 }).collect() };
    let (sl, sr) = (sharp(left), sharp(right));
    let levels = |x: &[f32]| {
        let mut v: Vec<f64> = x.chunks(RATE / 50).map(power).collect();
        v.sort_by(f64::total_cmp);
        (v[v.len() / 10], v[v.len() - 1])
    };
    let ((quiet_l, top_l), (quiet_r, top_r)) = (levels(&sl), levels(&sr));
    // A computer's track is digitally silent between turns: measured against that, any rustle would
    // stand out like a voice. What is 50 dB under the loudest moment counts as silence.
    let least = (top_l.max(top_r) * 1e-5).max(1e-12);
    let (quiet_l, quiet_r) = (quiet_l.max(least), quiet_r.max(least));
    // The same with the low tones, for two that hear the same: which of them is the clearer one.
    let ((full_l, high_l), (full_r, high_r)) = (levels(left), levels(right));
    let least = (high_l.max(high_r) * 1e-5).max(1e-12);
    let (full_l, full_r) = (full_l.max(least), full_r.max(least));

    let windows: Vec<(usize, usize, isize)> = (-(STEP as isize)..n as isize)
        .step_by(STEP)
        .map(|from| (from.max(0) as usize, ((from + WINDOW as isize) as usize).min(n), from))
        .collect();
    // Per window how well the two agree at best, the right way up and upside down (a microphone or
    // cable wired the other way round), and at which lag.
    let found: Vec<[(f64, isize); 2]> = windows
        .iter()
        .map(|&(a, b, _)| {
            let size = (power(&sl[a..b]) * power(&sr[a..b])).sqrt().max(1e-14);
            let mut best = [(0.0, 0isize); 2];
            for lag in -LAGS..=LAGS {
                let (s, e) = ((a as isize).max(-lag), (b as isize).min(n as isize - lag));
                if e <= s {
                    continue;
                }
                let (s, e) = (s as usize, e as usize);
                let dot: f64 = sl[s..e].iter().zip(&sr[(s as isize + lag) as usize..]).map(|(x, y)| (*x * *y) as f64).sum();
                let agree = dot / (e - s) as f64 / size;
                for (way, best) in [agree, -agree].into_iter().zip(&mut best) {
                    if way > best.0 {
                        *best = (way, lag);
                    }
                }
            }
            best
        })
        .collect();
    // Which way up is the same for the whole recording: one odd second does not turn it over.
    let votes = |way: usize| found.iter().map(|f| (f[way].0 - SAME).max(0.0)).sum::<f64>();
    let way = usize::from(votes(1) > votes(0));
    let sign = if way == 1 { -1.0 } else { 1.0 };

    let mut out = vec![0f64; n];
    let mut total = vec![1e-9f64; n];
    for (&(a, b, from), found) in windows.iter().zip(&found) {
        let (pl, pr) = (power(&sl[a..b]), power(&sr[a..b]));
        // How far the speech stands out in each.
        let (over_l, over_r) = (pl / quiet_l, pr / quiet_r);
        let (agree, lag) = found[way];
        let (gain_l, gain_r, lag) = if agree > SAME {
            let (l, r) = ((power(&left[a..b]) / full_l).sqrt(), (power(&right[a..b]) / full_r).sqrt());
            let share = l / (l + r).max(1e-30);
            (share, sign * (1.0 - share), lag)
        } else {
            let share = over_l.powi(3) / (over_l.powi(3) + over_r.powi(3)).max(1e-30);
            // Speech of its own: well above its own silence, and not just the other's voice leaking
            // in (which is 15 dB softer or more).
            let speaks = |over: f64, own: f64, other: f64| (over / 30.0).min(1.0) * (own / other.max(1e-14) / 0.03).min(1.0);
            (share.max(speaks(over_l, pl, pr)), (1.0 - share).max(speaks(over_r, pr, pl)), 0)
        };
        for i in a..b {
            let t = (i as isize - from) as f64 / WINDOW as f64;
            let w = 0.5 - 0.5 * (std::f64::consts::TAU * t).cos();
            let j = i as isize + lag;
            let r = if j >= 0 && (j as usize) < n { right[j as usize] } else { 0.0 };
            out[i] += w * (left[i] as f64 * gain_l + r as f64 * gain_r);
            total[i] += w;
        }
    }
    let mut out: Vec<f32> = out.iter().zip(&total).map(|(v, t)| (v / t) as f32).collect();
    // Two loud voices at once can go past full scale: everything a little softer then.
    let top = out.iter().fold(0f32, |m, v| m.max(v.abs()));
    if top > 0.99 {
        out.iter_mut().for_each(|v| *v *= 0.99 / top);
    }
    out
}

fn power(x: &[f32]) -> f64 {
    x.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / x.len().max(1) as f64
}

/// Less steady noise (a fan, traffic, hiss). `around` is a longer piece of the same recording, to
/// hear what the noise is; `most` is how far it goes down at most (dB): taking it all away takes
/// the ends of words along.
pub fn less_noise(x: &[f32], around: &[f32], most: f64) -> Vec<f32> {
    const FFT: usize = 512;
    const HOP: usize = 128;
    let mut plan = FftPlanner::<f64>::new();
    let (fwd, inv) = (plan.plan_fft_forward(FFT), plan.plan_fft_inverse(FFT));
    let window: Vec<f64> = (0..FFT).map(|i| (0.5 - 0.5 * (std::f64::consts::TAU * i as f64 / FFT as f64).cos()).sqrt()).collect();
    let spectrum = |x: &[f32], at: isize, buf: &mut Vec<Complex<f64>>| {
        for (i, b) in buf.iter_mut().enumerate() {
            let k = at + i as isize;
            let v = if k >= 0 && (k as usize) < x.len() { x[k as usize] as f64 } else { 0.0 };
            *b = Complex::new(v * window[i], 0.0);
        }
        fwd.process(buf);
    };
    let bins = FFT / 2 + 1;
    let mut buf = vec![Complex::default(); FFT];
    // The noise per band: the quietest fifth of the time around the quote.
    let source = if around.len() >= x.len() { around } else { x };
    if source.len() < RATE {
        return x.to_vec();
    }
    let mut heard: Vec<Vec<f64>> = vec![Vec::new(); bins];
    for at in (0..source.len() - FFT).step_by(FFT / 2) {
        spectrum(source, at as isize, &mut buf);
        let loud = buf[..bins].iter().map(|c| c.norm_sqr()).sum::<f64>();
        // Digital silence (a muted microphone) says nothing about the room.
        if loud > 1e-9 {
            for (h, c) in heard.iter_mut().zip(&buf) {
                h.push(c.norm_sqr());
            }
        }
    }
    if heard[0].len() < 20 {
        return x.to_vec();
    }
    let noise: Vec<f64> = heard
        .iter_mut()
        .map(|h| {
            let k = h.len() / 5;
            // The lowest fifth of an exponential spread ends at 0.22 of its mean.
            *h.select_nth_unstable_by(k, f64::total_cmp).1 / 0.22
        })
        .collect();
    let least = 10f64.powf(-most / 20.0);
    let mut out = vec![0f64; x.len() + FFT];
    let mut before = vec![1f64; bins];
    let mut at = -(FFT as isize) + HOP as isize;
    while at < x.len() as isize {
        spectrum(x, at, &mut buf);
        for k in 0..bins {
            // Decision-directed Wiener gain (Ephraim and Malah 1984): follows speech at once and lets
            // go of it slowly, which keeps the rest from tinkling.
            let now = buf[k].norm_sqr() / noise[k].max(1e-14);
            let snr = 0.96 * before[k] + 0.04 * (now - 1.0).max(0.0);
            let snr = snr.max((now - 1.0).max(0.0) * 0.3);
            let gain = (snr / (1.0 + snr)).max(least);
            before[k] = gain * gain * now;
            buf[k] *= gain;
            if k > 0 && k < FFT / 2 {
                buf[FFT - k] *= gain;
            }
        }
        inv.process(&mut buf);
        for (i, b) in buf.iter().enumerate() {
            let k = at + i as isize;
            if k >= 0 && (k as usize) < x.len() {
                // Four windows overlap; squared they add up to 2.
                out[k as usize] += b.re / FFT as f64 * window[i] / 2.0;
            }
        }
        at += HOP as isize;
    }
    out.truncate(x.len());
    out.into_iter().map(|v| v as f32).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Noise in syllables: a stand-in for speech, the same for the same seed.
    fn speech(seed: u32, n: usize) -> Vec<f32> {
        let mut r = seed;
        let mut low = 0f32;
        (0..n)
            .map(|i| {
                r = r.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                low = 0.7 * low + (r >> 8) as f32 / (1u32 << 24) as f32 - 0.5;
                0.3 * low * (std::f32::consts::PI * 3.0 * i as f32 / RATE as f32).sin().max(0.0)
            })
            .collect()
    }
    fn hiss(seed: u32, n: usize, size: f32) -> Vec<f32> {
        let mut r = seed;
        (0..n)
            .map(|_| {
                r = r.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                size * ((r >> 8) as f32 / (1u32 << 23) as f32 - 1.0)
            })
            .collect()
    }
    /// How much of `x` is `voice` and how much is not, in dB.
    fn clear(x: &[f32], voice: &[f32]) -> f64 {
        let dot: f64 = x.iter().zip(voice).map(|(a, b)| (a * b) as f64).sum();
        let gain = dot / voice.iter().map(|v| (v * v) as f64).sum::<f64>();
        let rest: f64 = x.iter().zip(voice).map(|(a, b)| (*a as f64 - gain * *b as f64).powi(2)).sum();
        10.0 * (gain * gain * voice.iter().map(|v| (v * v) as f64).sum::<f64>() / rest).log10()
    }

    #[test]
    fn two_microphones_on_a_table_are_lined_up() {
        let n = 5 * RATE;
        let voice = speech(1, n);
        // The second hears it 12 samples later; each has its own noise.
        let left: Vec<f32> = voice.iter().zip(hiss(5, n, 0.05)).map(|(v, h)| v + h).collect();
        let right: Vec<f32> = (0..n).map(|i| if i >= 12 { voice[i - 12] } else { 0.0 }).zip(hiss(9, n, 0.05)).map(|(v, h)| v + h).collect();
        let sum: Vec<f32> = left.iter().zip(&right).map(|(a, b)| (a + b) / 2.0).collect();
        let best = one_microphone(&left, &right);
        let (added, one, lined) = (clear(&sum, &voice), clear(&left, &voice), clear(&best, &voice));
        assert!(lined > one + 2.0 && lined > added + 6.0, "added up {added:.1}, one {one:.1}, lined up {lined:.1} dB");
    }

    /// One of the two wired the other way round: added up, the voice would cancel out.
    #[test]
    fn a_microphone_that_is_upside_down_is_turned_over() {
        let n = 5 * RATE;
        let voice = speech(1, n);
        let left: Vec<f32> = voice.iter().zip(hiss(5, n, 0.05)).map(|(v, h)| v + h).collect();
        let right: Vec<f32> = (0..n).map(|i| if i >= 12 { -voice[i - 12] } else { 0.0 }).zip(hiss(9, n, 0.05)).map(|(v, h)| v + h).collect();
        let (one, both) = (clear(&left, &voice), clear(&one_microphone(&left, &right), &voice));
        assert!(both > one + 2.0, "one {one:.1}, both {both:.1} dB");
    }

    #[test]
    fn with_a_microphone_each_the_speaker_is_followed() {
        let n = 6 * RATE;
        let (a, b) = (speech(1, n), speech(2, n));
        // An online call: first one speaks, then the other; each track has only its own noise.
        let half = n / 2;
        let left: Vec<f32> = hiss(5, n, 0.01).iter().enumerate().map(|(i, h)| h + if i < half { a[i] } else { 0.0 }).collect();
        let right: Vec<f32> = hiss(9, n, 0.01).iter().enumerate().map(|(i, h)| h + if i >= half { b[i] } else { 0.0 }).collect();
        let one = one_microphone(&left, &right);
        assert!(clear(&one[..half - RATE], &a[..half - RATE]) > clear(&left[..half - RATE], &a[..half - RATE]) - 1.0);
        assert!(clear(&one[half + RATE..], &b[half + RATE..]) > clear(&right[half + RATE..], &b[half + RATE..]) - 1.0);
        // The listener says "yes", bumps the table, or a rustle comes in on a track that is digitally
        // silent: the one who speaks keeps every word. (Gain per quarter second of the speaker's voice.)
        let kept = |out: &[f32], voice: &[f32]| -> f64 {
            out.chunks(RATE / 4)
                .zip(voice.chunks(RATE / 4))
                .filter(|(_, v)| power(v) > 1e-4)
                .map(|(o, v)| o.iter().zip(v).map(|(a, b)| (a * b) as f64).sum::<f64>() / v.iter().map(|v| (v * v) as f64).sum::<f64>())
                .fold(f64::MAX, f64::min)
        };
        let speaker: Vec<f32> = a.iter().zip(hiss(5, n, 0.004)).map(|(v, h)| v + h).collect();
        let at = 3 * RATE;
        let mut yes = vec![0f32; n];
        yes[at..at + RATE / 3].copy_from_slice(&b[RATE / 3..2 * (RATE / 3)]);
        let mut rustle = vec![0f32; n];
        rustle[at..at + RATE / 3].copy_from_slice(&hiss(7, RATE / 3, 0.005));
        let bump: Vec<f32> = (0..n).map(|i| if i >= at { let t = (i - at) as f32 / RATE as f32; 0.2 * (220.0 * t).sin() * (-t / 0.05).exp() } else { 0.0 }).collect();
        for (name, other) in [("yes", yes), ("rustle", rustle), ("bump", bump)] {
            let left_right = kept(&one_microphone(&speaker, &other), &a);
            let right_left = kept(&one_microphone(&other, &speaker), &a);
            assert!(left_right > 0.85 && right_left > 0.85, "{name}: {left_right:.2} {right_left:.2}");
        }
        // The other's voice leaking into this microphone, later and 20 dB softer, stays down.
        let leak: Vec<f32> = (0..n).map(|i| if i >= 1_920 { 0.1 * a[i - 1_920] } else { 0.0 }).zip(hiss(9, n, 0.002)).map(|(v, h)| v + h).collect();
        let clean = clear(&one_microphone(&leak, &speaker), &a);
        assert!(clean > 22.0, "echo: {clean:.1} dB");
        // One microphone on both sides stays as it is.
        assert_eq!(one_microphone(&left, &left), left);
        assert!(one_microphone(&[], &[]).is_empty());
        assert_eq!(one_microphone(&[0.1; 5], &[0.2; 5]).len(), 5);
    }

    #[test]
    fn steady_noise_goes_down_and_speech_stays() {
        let n = 8 * RATE;
        let voice: Vec<f32> = speech(1, n).iter().enumerate().map(|(i, v)| if i < 2 * RATE { 0.0 } else { *v }).collect();
        let x: Vec<f32> = voice.iter().zip(hiss(5, n, 0.02)).map(|(v, h)| v + h).collect();
        let y = less_noise(&x, &x, 10.0);
        let db = |x: &[f32]| 10.0 * power(x).log10();
        let down = db(&x[RATE / 2..RATE * 3 / 2]) - db(&y[RATE / 2..RATE * 3 / 2]);
        assert!(down > 7.0 && down < 10.5, "{down:.1} dB");
        assert!(clear(&y[2 * RATE..], &voice[2 * RATE..]) > clear(&x[2 * RATE..], &voice[2 * RATE..]));
        // Too short to know the noise, or silence: left alone.
        assert_eq!(less_noise(&x[..100], &x[..100], 10.0), x[..100].to_vec());
        assert!(less_noise(&vec![0.0; n], &vec![0.0; n], 10.0).iter().all(|v| *v == 0.0));
    }
}
