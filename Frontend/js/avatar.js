export async function resizeAvatar(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024 || !file.size) throw new Error('Choose a JPG, PNG or WebP photo under 5 MB.');
  const bitmap=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas');canvas.width=320;canvas.height=320;
    const ctx=canvas.getContext('2d');
    const square=Math.min(bitmap.width,bitmap.height);
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,320,320);
    ctx.drawImage(bitmap,(bitmap.width-square)/2,(bitmap.height-square)/2,square,square,0,0,320,320);
    return canvas.toDataURL('image/jpeg',.83);
  }finally{bitmap.close();}
}
