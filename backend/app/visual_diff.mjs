import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

let input = '';
for await (const chunk of process.stdin) input += chunk;

const request = JSON.parse(input);
const current = PNG.sync.read(Buffer.from(request.current, 'base64'));
const currentPng = PNG.sync.write(current, { deflateLevel: 9 }).toString('base64');

if (!request.baseline) {
  process.stdout.write(JSON.stringify({
    changedPercent: null,
    diffPng: null,
    dimensionsChanged: false,
    currentPng,
  }));
} else {
  const baseline = PNG.sync.read(Buffer.from(request.baseline, 'base64'));
  if (current.width !== baseline.width || current.height !== baseline.height) {
    process.stdout.write(JSON.stringify({
      changedPercent: 100,
      diffPng: null,
      dimensionsChanged: true,
      currentPng,
    }));
  } else {
    const diff = new PNG({ width: current.width, height: current.height });
    const changedPixels = pixelmatch(
      current.data,
      baseline.data,
      diff.data,
      current.width,
      current.height,
      { threshold: 0.12, includeAA: false, alpha: 0.65 },
    );
    process.stdout.write(JSON.stringify({
      changedPercent: Number((changedPixels * 100 / (current.width * current.height)).toFixed(2)),
      diffPng: PNG.sync.write(diff, { deflateLevel: 9 }).toString('base64'),
      dimensionsChanged: false,
      currentPng,
    }));
  }
}
