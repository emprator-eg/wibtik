// Host-based routing for the webtik Pages project.
export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname;

  if (host === 'admin.amrgta.tech') {
    if (url.pathname === '/' || url.pathname === '') {
      const target = new URL('/admin.html', url);
      return context.next(new Request(target.toString(), context.request));
    }
    return context.next();
  }

  if (url.pathname === '/admin' || url.pathname === '/admin.html' || url.pathname === '/admin/') {
    return Response.redirect('https://admin.amrgta.tech/', 301);
  }

  return context.next();
}
