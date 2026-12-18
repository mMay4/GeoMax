/** Acordeón exclusivo: un solo identificador abierto, o ninguno. */
export function nextExpandedNotification(current,id){
  return current===id?null:id
}
