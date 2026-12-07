const allowed = h => h==="video.twimg.com" || h==="pbs.twimg.com" || h.endsWith(".twimg.com");
export async function onRequestGet({request}) {
  try {
    const u=new URL(request.url), target=u.searchParams.get("url");
    if(!target) return Response.json({error:"Video URL is required."},{status:400});
    let current=target, upstream;
    for(let i=0;i<4;i++){
      const v=new URL(current);
      if(v.protocol!=="https:"||!allowed(v.hostname)) throw new Error("Only approved X media hosts are supported.");
      const headers=new Headers({"User-Agent":"Mozilla/5.0 Tweet2Video"});
      const range=request.headers.get("Range"); if(range)headers.set("Range",range);
      upstream=await fetch(current,{headers,redirect:"manual"});
      if([301,302,303,307,308].includes(upstream.status)){
        const loc=upstream.headers.get("Location"); if(!loc)throw new Error("Media redirect had no destination.");
        current=new URL(loc,current).toString(); continue;
      }
      break;
    }
    if(!upstream)throw new Error("Could not reach media host.");
    if(!upstream.ok&&upstream.status!==206) return Response.json({error:`Media host returned HTTP ${upstream.status}.`},{status:upstream.status});
    const headers=new Headers();
    headers.set("Content-Type",upstream.headers.get("Content-Type")||"video/mp4");
    headers.set("Content-Disposition",'attachment; filename="x-video.mp4"');
    headers.set("Accept-Ranges","bytes");
    for(const h of ["Content-Length","Content-Range"])if(upstream.headers.get(h))headers.set(h,upstream.headers.get(h));
    headers.set("Access-Control-Allow-Origin","*");
    return new Response(upstream.body,{status:upstream.status,headers});
  } catch(e) { return Response.json({error:e.message||"Video proxy failed."},{status:400}); }
}
