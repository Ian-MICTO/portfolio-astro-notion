export type SectionId =
  | 'home'
  | 'about'
  | 'info'
  | 'style'
  | 'works'
  | 'contact'
  | 'comments';

export interface SectionConfig {
  id: SectionId;
  label: string;
  enabled: boolean;
}

export interface HeroItem {
  id: string;
  sectionId: string;
  imageUrl: string | null;
}

export interface ContentItem {
  id: string;
  name: string;
  tag?: string;
  content: string;
  imageUrl: string | null;
}

export interface InfoItem {
  id: string;
  name: string;
  type?: string;
  content: string;
}

export interface StylePanelItem {
  id: string;
  name: string;
  panelNumber: number;
  description: string;
  imageUrl: string | null;
}

export interface WorkItem {
  id: string;
  name: string;
  imageUrl: string | null;
}

export interface ContactItem {
  id: string;
  name: string;
  description: string;
  link: string | null;
}

export interface CommentItem {
  id: string;
  name: string;
  comment: string;
  profileLink: string | null;
}
