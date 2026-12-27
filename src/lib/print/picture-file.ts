/** A picture drawn on the member's device, as a file for the share sheet or to save. */

/** "Sommerkonzert 2027" → "Sommerkonzert-2027.png" */
export const pictureName = (title: string) => `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.png`;

export async function pictureFile(canvas: HTMLCanvasElement, title: string): Promise<File> {
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
	if (!blob) throw new Error('No picture');
	return new File([blob], pictureName(title), { type: 'image/png' });
}

/** Whether this device's share sheet takes the picture. */
export const canSharePicture = (picture: File | undefined): picture is File => !!picture && !!navigator.canShare?.({ files: [picture] });

/** Opens the share sheet; false when that failed. Closing it isn't a failure. */
export async function sharePicture(picture: File, text: string): Promise<boolean> {
	try {
		await navigator.share({ files: [picture], text });
		return true;
	} catch (error) {
		return (error as DOMException).name === 'AbortError';
	}
}

export function savePicture(picture: File) {
	const link = document.createElement('a');
	link.href = URL.createObjectURL(picture);
	link.download = picture.name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
