export const getStore=(env,name)=>({get:(k)=>env.EAG3D_KV.get(name+":"+k,"json"),setJSON:(k,v)=>env.EAG3D_KV.put(name+":"+k,JSON.stringify(v))});
