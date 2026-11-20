export const TOKEN_KEY = 'koperasi_token'

export async function installSession(context, token) {
  await context.addInitScript(
    ({ key, value }) => sessionStorage.setItem(key, value),
    { key: TOKEN_KEY, value: token },
  )
}
