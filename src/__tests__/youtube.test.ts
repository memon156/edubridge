import { describe, expect, it } from 'vitest';
import {
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeSearchUrl,
  getYouTubeThumbnailUrl,
  getYouTubeWatchUrl,
  isYouTubeUrl,
  parseYouTubeLecture,
} from '../utils/youtube';

describe('youtube lecture URL parser', () => {
  it('extracts valid 11-character IDs from standard YouTube URL formats', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/live/dQw4w9WgXcQ?feature=share')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://m.youtube.com/watch?v=abc_DEF-123&list=PL123')).toBe('abc_DEF-123');
  });

  it('rejects unsafe schemes, non-YouTube domains, and invalid IDs', () => {
    expect(extractYouTubeVideoId('')).toBeNull();
    expect(extractYouTubeVideoId('javascript:alert(1)')).toBeNull();
    expect(extractYouTubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYouTubeVideoId('https://notyoutube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=bad!id12345')).toBeNull();
    expect(extractYouTubeVideoId('ftp://youtu.be/dQw4w9WgXcQ')).toBeNull();
    expect(isYouTubeUrl('https://vimeo.com/123456')).toBe(false);
  });

  it('builds safe privacy-enhanced embed, watch, thumbnail, and search URLs', () => {
    const parsed = parseYouTubeLecture('https://youtu.be/dQw4w9WgXcQ');
    expect(parsed).toEqual({
      videoId: 'dQw4w9WgXcQ',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1',
      watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    });
    expect(getYouTubeEmbedUrl('dQw4w9WgXcQ')).toContain('youtube-nocookie.com/embed/');
    expect(getYouTubeWatchUrl('dQw4w9WgXcQ')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(getYouTubeThumbnailUrl('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(getYouTubeSearchUrl('Class 9 Biology Cell Structure')).toBe(
      'https://www.youtube.com/results?search_query=Class%209%20Biology%20Cell%20Structure'
    );
  });
});
