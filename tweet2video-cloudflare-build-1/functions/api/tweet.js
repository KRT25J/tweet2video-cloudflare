const API_BASE = "https://api.vxtwitter.com/Twitter/status/";
function getId(input) {
  let u; try { u = new URL(input); } catch { throw new Error("Enter a valid X/Twitter post URL."); }
  const host=u.hostname.toLowerCase().replace(/^www\./,"");
  if(!["x.com","twitter.com","mobile.twitter.com","mobile.x.com"].includes(host)) throw new Error("Only x.com or twitter.com URLs are supported.");
  const m=u.pathname.match(/\/status\/(\d+)/); if(!m) throw new Error("That URL does not contain a post ID.");
  return m[1];
}
const pick=(...v)=>v.find(x=>typeof x==="string"&&x.trim())||"";
export async function onRequestPost({request}) {
  try {
    const body=await request.json(); if(typeof body.url!=="string") throw new Error("Post URL is required.");
    const id=getId(body.url);
    const r=await fetch(API_BASE+id,{headers:{"Accept":"application/json","User-Agent":"Tweet2Video/1.0"}});
    if(!r.ok) throw new Error(`Metadata provider returned HTTP ${r.status}.`);
    const raw=await r.json(), t=raw.tweet||raw, author=t.author||raw.author||{};
    let media=t.mediaURLs||t.media_urls||raw.mediaURLs||raw.media_urls||[]; if(!Array.isArray(media))media=[];
    const video=media.find(x=>typeof x==="string"&&/\.(mp4|m3u8)(?:$|\?)/i.test(x))||media.find(x=>typeof x==="string"&&/video\.twimg\.com/i.test(x))||"";
    const result={id,text:pick(t.text,t.full_text,raw.text,raw.tweetText),authorName:pick(author.name,author.display_name,raw.author_name,raw.user_name,"X user"),handle:pick(author.screen_name,author.username,raw.screen_name,raw.user_screen_name),mediaUrls:media.filter(x=>typeof x==="string"),videoUrl:video,source:"vxtwitter"};
    if(!result.text&&!result.videoUrl&&!result.mediaUrls.length)throw new Error("No usable post data was returned. The post may be private, deleted, or restricted.");
    return Response.json(result);
  } catch(e) { return Response.json({error:e.message||"Could not fetch post."},{status:400}); }
}
