/**
 * Where a longitude sits along the sky picture, given the Ascendant:
 * 0 = rising, 90 = overhead, 180 = setting, 270 = lowest point.
 * Degrees ahead of the Ascendant (houses 1-6) have not risen yet, so the
 * angle runs backwards through the zodiac.
 */
export const skyAngle = (lon: number, asc: number) => ((asc - lon) % 360 + 360) % 360;
