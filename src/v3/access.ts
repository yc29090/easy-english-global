import {HttpError,member} from '../security.ts';
export type V3Access='off'|'admin'|'public';
export function v3Access(env:Record<string,string|undefined>):V3Access{
 const value=env.V3_ACCESS||'off';if(!['off','admin','public'].includes(value))throw new Error('Invalid V3_ACCESS');
 if(value==='public'&&env.V3_RELEASE_ACCEPTED!=='true')throw new Error('V3 public release requires owner acceptance');
 return value as V3Access;
}
export function authorizeV3(user:any,access:V3Access='off'){
 if(access==='off')throw new HttpError(404,'3.0尚未启用');
 if(!user||user.disabled)throw new HttpError(401,'请先使用现有账号登录');
 if(user.must_change_password)throw new HttpError(403,'请先修改临时密码');
 if(access==='admin'&&user.role!=='admin')throw new HttpError(403,'3.0仅供管理员测试');
 return {full:member(user)||(access==='admin'&&user.role==='admin'),adminPreview:access==='admin'};
}
