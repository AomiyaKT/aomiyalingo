// The legacy bundle has several hundred literal light colors. Convert only CSS
// declarations. Never touch QR codes, text, classroom imagery or inline artwork.
const direct = {
  '58cc02': 'efad54',
  '58a700': 'f3b963',
  '46a302': 'ab672d',
  '1cb0f6': '7fc1e8',
  '1899d6': '90cbef',
  '84d8ff': '5b94bc',
  ff4b4b: 'ff8777',
  ea2b2b: 'ff9382',
  ffc800: 'ffc76c',
  '3c3c3c': 'f3eee5',
  '4b4b4b': 'e5e7ed',
  777777: 'b1bfcf',
  888888: 'aab9cc',
  afafaf: '95a7bd',
  e5e5e5: '30435b',
  f7f7f7: '14243a',
  ffffff: '172941',
  '000000': '070e1d',
};
function convert(value, prop) {
  let h = value.slice(1).toLowerCase();
  if (h.length === 3 || h.length === 4) h = Array.from(h, (c) => c + c).join('');
  const key = h.slice(0, 6),
    alpha = h.slice(6);
  const ink =
    /^(?:color|fill|stroke|text-decoration-color|--(?:.*-)?(?:fg|ink|text|muted|accent|red|blue))$/.test(
      prop,
    );
  const edge = /border|outline|shadow|edge|line$/.test(prop);
  const [r, g, b] = key.match(/../g).map((t) => parseInt(t, 16));
  const hi = Math.max(r, g, b),
    lo = Math.min(r, g, b);
  if (alpha && parseInt(alpha, 16) < 110) return value;
  let shade = direct[key];
  if (ink && lo > 205) shade = 'f8eedb';
  else if (edge && lo > 215) shade = '344962';
  else if (!shade) {
    if (hi - lo < 24)
      shade = ink
        ? hi < 100
          ? 'edf0f5'
          : 'b8c7d9'
        : edge
          ? '354a65'
          : hi > 175
            ? '172a41'
            : '101d31';
    else {
      const warm = r >= g && r >= b;
      const hue = warm
        ? g > b + 28
          ? 'gold'
          : 'red'
        : g >= b
          ? 'green'
          : r > g + 5
            ? 'purple'
            : 'blue';
      const bg = {
        gold: '392e24',
        red: '402531',
        green: '193933',
        blue: '1b3750',
        purple: '302e4b',
      };
      const line = {
        gold: '826640',
        red: '834352',
        green: '3d7768',
        blue: '365c7b',
        purple: '5b5379',
      };
      const fg = {
        gold: 'f3bc72',
        red: 'ff9485',
        green: '8ddbbb',
        blue: '91cef3',
        purple: 'c3b4f4',
      };
      shade = ink ? fg[hue] : edge ? line[hue] : lo > 130 ? bg[hue] : hi > 140 ? line[hue] : key;
    }
  }
  return '#' + shade + alpha;
}
export function shade(css) {
  return css.replace(/([\w-]+)\s*:\s*([^{};]*)(?=[;}])/g, (whole, prop, body) => {
    if (
      !/color|background|border|outline|shadow|fill|stroke|^--/.test(prop) ||
      body.includes('data:')
    )
      return whole;
    return (
      prop +
      ': ' +
      body
        .replace(/#[0-9a-f]{3,8}\b/gi, (s) =>
          [4, 5, 7, 9].includes(s.length) ? convert(s, prop) : s,
        )
        .replace(/\bwhite\b/gi, prop === 'color' ? '#fff0dc' : '#172941')
        .replace(/\bblack\b/gi, prop === 'color' ? '#f4eade' : '#0d182d')
    );
  });
}
