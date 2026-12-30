/** Opens the phone's share sheet, or copies the link where there is none. */
export async function share(text: string, url: string, copy = url): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Letter Riot', text, url });
      return 'shared';
    }
    await navigator.clipboard.writeText(copy);
    return 'copied';
  } catch (error) {
    // Closing the share sheet is not a failure.
    return (error as Error).name === 'AbortError' ? 'shared' : 'failed';
  }
}
