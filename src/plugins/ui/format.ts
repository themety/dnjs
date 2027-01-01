// Sizes and dates, written as Dos Navigator writes them.
import type { Format } from './contract.ts';

const UNITS = ['', 'K', 'M', 'G', 'T', 'P'];

export const format: Format = {
  size(bytes, width) {
    let value = bytes;
    for (const [i, unit] of UNITS.entries()) {
      const text = `${group(value)}${unit}`;
      if (text.length <= width || i === UNITS.length - 1) {
        return text;
      }
      value = Math.round(value / 1024);
    }
    return '';
  },
  date: (date) =>
    `${String(date.getDate()).padStart(2, ' ')}-${two(date.getMonth() + 1)}-${two(date.getFullYear() % 100)}`,
  time: (date) => `${two(date.getHours())}:${two(date.getMinutes())}`,
};

function group(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+$)/g, ',');
}

function two(value: number): string {
  return String(value).padStart(2, '0');
}
