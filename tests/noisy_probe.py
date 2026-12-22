"""Synthetic Q30 pink-noise model. Compare expected power and 390 ms RMS variation."""
import math,random,statistics
rng=random.Random(7)
for center in (60,110,6000):
 # Ideal rectangular band, independent Gaussian Fourier components at 1/T spacing.
 bins=[k for k in range(1,math.ceil(.39*center*1.1)) if abs(k/.39-center)<=center/60]
 if not bins:
  print(center,'Hz: no complete bin, bandwidth x duration',round(.39*center/30,2))
  continue
 levels=[10*math.log10(sum((rng.gauss(0,1)**2+rng.gauss(0,1)**2)/k for k in bins)) for _ in range(3000)]
 print(center,'Hz:',len(bins),'bins, SD',round(statistics.stdev(levels),2),'dB before normalization')
