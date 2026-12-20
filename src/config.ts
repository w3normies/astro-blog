import type { Site, SocialObjects } from "./types";

export const SITE: Site = {
  website: "https://blog.hartakarun.my.id/",
  author: "Manggala",
  desc: "Arsip tulisan Manggala dari Jurnal Mangga, Menulis dalam Tidur.",
  title: "Jurnal Mangga",
  ogImage: "/assets/archive-header-mengapa-harus-manggala-full.jpg",
  lightAndDarkMode: true,
  postPerPage: 10,
  scheduledPostMargin: 15 * 60 * 1000, // 15 minutes
};

export const LOCALE = {
  lang: "id",
  langTag: ["id-ID"],
} as const;

export const LOGO_IMAGE = {
  enable: false,
  svg: true,
  width: 216,
  height: 46,
};

export const SOCIALS: SocialObjects = [];
