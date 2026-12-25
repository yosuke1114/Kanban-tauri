/** ユーザー指定の背景色に対して読みやすい文字色（黒系/白）を返す */
export const getReadableTextColor = (hex: string): string => {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return "#ffffff";

  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(match[1].slice(i, i + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const DARK_LUMINANCE = 0.0089; // #1a1a1a

  const contrastWithWhite = 1.05 / (luminance + 0.05);
  const contrastWithDark = (luminance + 0.05) / (DARK_LUMINANCE + 0.05);
  return contrastWithWhite >= contrastWithDark ? "#ffffff" : "#1a1a1a";
};
