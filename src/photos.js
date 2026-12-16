// Keep the public copy small for mobile connections.
// Drawing only the pixels into a new JPEG removes the source file's GPS tags.
export async function preparePhoto(file) {
  if (file.size > 15000000) throw new Error('Choose a photo up to 15 MB.');
  const formats = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
  const phonePhoto = !file.type && /\.hei[cf]$/i.test(file.name);
  if (!formats.includes(file.type) && !phonePhoto) throw new Error('Choose a JPEG, PNG or WebP photo.');
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new Error('This browser could not open the photo. Try a JPEG, PNG or WebP.');
  } finally {
    URL.revokeObjectURL(url);
  }

  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 800 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare the photo. Try a smaller one.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let photo = canvas.toDataURL('image/jpeg', 0.75);
  if (photo.length > 600000) photo = canvas.toDataURL('image/jpeg', 0.55);
  if (!photo.startsWith('data:image/jpeg;base64,') || photo.length > 600000) {
    throw new Error('Try a smaller photo.');
  }
  return photo;
}
