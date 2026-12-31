// Only reviewed, site-hosted assets appear in the built-in image choices.
// External HTTPS image URLs are editorially supplied, not uploaded or copied.
export const BLOG_COVER_OPTIONS = [
 {url:"/blog-covers/vision.webp",label:"Studio worship",alt:"A small group gathered in a circle for worship with an acoustic guitar"},
 {url:"/blog-covers/worship.webp",label:"Authentic worship",alt:"A woman with her eyes closed and a hand over her heart in worship"},
 {url:"/blog-covers/hospitality.webp",label:"Hospitality",alt:"Two women sharing bread at Christmas"},
 {url:"/adeniyi-owolabi-portrait.jpg.png",label:"Founder portrait",alt:"Portrait of Adeniyi Owolabi, Worship Unscripted Birmingham vision convener"}
] as const;
export const DEFAULT_BLOG_COVER:string=BLOG_COVER_OPTIONS[0].url;
export const DEFAULT_BLOG_COVER_ALT:string=BLOG_COVER_OPTIONS[0].alt;
export const originalCovers:Record<string,typeof BLOG_COVER_OPTIONS[number]>={
 "why-worship-unscripted-birmingham-exists":BLOG_COVER_OPTIONS[0],
 "the-power-of-authentic-worship-beyond-music-and-performance":BLOG_COVER_OPTIONS[1],
 "making-room-lonely-neighbour-christmas-hospitality-11":BLOG_COVER_OPTIONS[2]
};
export function resolveCover(slug:string,post?:{cover_image_url:string|null;cover_image_alt:string}|null){
 const url=safeBlogCover(post?.cover_image_url);
 const original=Object.hasOwn(originalCovers,slug)?originalCovers[slug]:undefined;
 if(!url||url.endsWith("/intimate-studio-gathering.svg"))return original||BLOG_COVER_OPTIONS[1];
 return {url,alt:post?.cover_image_alt||"Cover for "+slug.replace(/-/g," ")};
}
export function generated(url:string){return url.startsWith("/blog-covers/")||url.startsWith("/api/blog-cover/")}
export function safeBlogCover(value:unknown){
 if(typeof value!=="string")return "";
 const url=value.trim();
 if(!url)return "";
 if(/^\/api\/blog-cover\/[a-f0-9]{64}$/.test(url))return url;
 if(BLOG_COVER_OPTIONS.some(x=>x.url===url))return url;
 if(url.length>1200||/[\s<>"'\\]/.test(url))return "";
 try{
  const parsed=new URL(url);
  // Never allow script/data/file URLs or embedded credentials.
  if(parsed.protocol!=="https:"||!parsed.hostname||parsed.username||parsed.password)return "";
  return url;
 }catch{return ""}
}
export function blogCoverAlt(value:unknown){
 return typeof value==="string"?value.trim().slice(0,220):"";
}
