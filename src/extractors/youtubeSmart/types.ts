export type VideoData = {
  id: string;
  title?: { text?: string };
  author?: { name?: string };
  duration?: { seconds?: number | any };
  thumbnails?: Array<{ url?: string }>;
  view_count?: { text?: string };
};
