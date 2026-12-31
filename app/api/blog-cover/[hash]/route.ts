import {blogDb} from "@/lib/blog-manager";
export async function GET(_:Request,{params}:{params:Promise<{hash:string}>}){
 const {hash}=await params;
 if(!/^[a-f0-9]{64}$/.test(hash))return new Response(null,{status:404});
 const {rows:[cover]}=await blogDb().query("SELECT image FROM public.wu_blog_covers WHERE digest=$1 AND EXISTS (SELECT 1 FROM public.wu_blog_posts WHERE status='published' AND cover_image_url=$2)",[hash,"/api/blog-cover/"+hash]);
 if(!cover)return new Response(null,{status:404});
 return new Response(new Uint8Array(cover.image),{headers:{"Content-Type":"image/webp","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff"}});
}
