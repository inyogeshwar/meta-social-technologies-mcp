/**
 * Official Meta Graph API, Instagram Platform, Messaging & WhatsApp Error Codes Database
 * Grounded in docs/meta-api-reference/instagram-platform/instagram-graph-api/reference/error-codes.md
 */

const META_ERROR_CODES = [
  // Media & Container Errors
  { code: -2, subcode: 2207003, category: 'instagram_media', title: 'Download Timeout', message: 'It takes too long to download the media.', solution: 'A timeout occurred while downloading the media. Ensure your server responds quickly and retry.' },
  { code: -2, subcode: 2207020, category: 'instagram_media', title: 'Media Expired', message: 'The media you are trying to access has expired. Please try to upload again.', solution: 'Generate a new container ID and retry upload within 24 hours.' },
  { code: -1, subcode: 2207001, category: 'instagram_media', title: 'Instagram Server Error', message: 'Instagram internal server error.', solution: 'Temporary Meta server error. Wait 30 seconds and retry.' },
  { code: -1, subcode: 2207032, category: 'instagram_media', title: 'Create Media Failed', message: 'Create media fail, please try to re-create media.', solution: 'Failed to create a media container. Re-check file URL and retry.' },
  { code: -1, subcode: 2207053, category: 'instagram_media', title: 'Upload Error', message: 'Unknown upload error during video processing.', solution: 'Generate a new media container and use a resumable upload session for large videos.' },
  { code: 1, subcode: 2207057, category: 'instagram_media', title: 'Invalid Thumbnail Offset', message: 'Thumbnail offset must be >= 0 and < video duration.', solution: 'Provide thumbnail offset in milliseconds within the video duration.' },
  { code: 4, subcode: 2207051, category: 'rate_limit', title: 'Spam Rate Limit / Restriction', message: 'We restrict certain activity to protect our community.', solution: 'Publishing action was flagged as potential spam. Increase delay between requests and avoid duplicate links.' },
  { code: 9, subcode: 2207042, category: 'rate_limit', title: 'Publishing Quota Exceeded', message: 'Daily Content Publishing API limit reached.', solution: 'The account reached its 24h rolling publishing quota (check via get_content_publishing_limit). Wait for the rolling window to reset.' },
  { code: 24, subcode: 2207006, category: 'permissions', title: 'Media Not Found / Permission Denied', message: 'The media cannot be found or token lacks permissions.', solution: 'Verify token has instagram_basic and instagram_content_publish permissions, and recreate the container.' },
  { code: 24, subcode: 2207008, category: 'instagram_media', title: 'Container Builder Expired', message: 'The media builder creation id does not exist or has expired.', solution: 'Temporary error publishing a container. Retry 1-2 times in 30s-2min or recreate the container.' },
  { code: 25, subcode: 2207050, category: 'account', title: 'Instagram Account Restricted', message: 'The Instagram Professional account is inactive, checkpointed, or restricted.', solution: 'Log in to the Instagram app on a smartphone and complete verification/security prompts.' },
  { code: 100, subcode: 2207023, category: 'instagram_media', title: 'Unknown Media Type', message: 'The media type is unknown.', solution: 'Use supported media_type: IMAGE, VIDEO, REELS, STORIES, or CAROUSEL.' },
  { code: 100, subcode: 2207028, category: 'instagram_media', title: 'Invalid Carousel Count', message: 'Carousels need at least 2 photos/videos and no more than 20 items.', solution: 'Provide between 2 and 20 items in children parameter (older docs state 10, current API supports up to 20).' },
  { code: 100, subcode: 2207035, category: 'product_tagging', title: 'Product Tag Positions Invalid for Video', message: 'Product tag positions should not be specified for video media.', solution: 'Omit X/Y coordinates when tagging products in video media.' },
  { code: 100, subcode: 2207036, category: 'product_tagging', title: 'Product Tag Positions Required for Photo', message: 'Product tag positions are required for photo media.', solution: 'Include X/Y coordinates (0.0-1.0) when tagging products on images.' },
  { code: 100, subcode: 2207037, category: 'product_tagging', title: 'Invalid Product Tag', message: 'Product ID may be incorrect, deleted, or app user lacks catalog permission.', solution: 'Refresh available catalogs and eligible products before tagging.' },
  { code: 100, subcode: 2207040, category: 'instagram_media', title: 'Too Many User Tags', message: 'Cannot use more than 20 @ tags per created media.', solution: 'Reduce user @ tags to 20 or fewer.' },
  { code: 100, subcode: 2018007, category: 'instagram_dm', title: 'Invalid Direct Audio Format', message: 'Audio format rejected in Instagram Direct Message.', solution: 'Instagram Direct requires .m4a, .aac, .wav, or .mp4 containers up to 25MB (MP3/OGG unsupported).' },
  { code: 190, subcode: null, category: 'auth', title: 'Invalid / Expired Access Token', message: 'The access token is expired, malformed, or revoked.', solution: 'Re-authenticate with Facebook/Instagram Login or exchange for a fresh long-lived/permanent token.' },
  { code: 352, subcode: 2207026, category: 'instagram_media', title: 'Unsupported Video Codec / Format', message: 'The video format is not supported.', solution: 'Ensure video is MP4 or MOV container with H.264/HEVC video codec and AAC audio.' },
  { code: 9004, subcode: 2207052, category: 'instagram_media', title: 'Media URL Unreachable', message: 'The media could not be fetched from the supplied URI.', solution: 'Ensure media URL is public (HTTP 200), requires no auth/redirects, and has a valid SSL certificate.' },
  { code: 9007, subcode: 2207027, category: 'instagram_media', title: 'Media Processing Incomplete', message: 'The media is not ready for publishing, please wait for a moment.', solution: 'Poll GET /<container_id>?fields=status_code until status_code is FINISHED before calling media_publish.' },
  { code: 36000, subcode: 2207004, category: 'instagram_media', title: 'Image Too Large', message: 'The image is too large to download. Must be less than 8 MiB.', solution: 'Compress image under 8 MiB and retry.' },
  { code: 36001, subcode: 2207005, category: 'instagram_media', title: 'Unsupported Image Format', message: 'The image format is not supported.', solution: 'Use standard JPEG (MPO/JPS extended JPEG formats are not supported) or check token permissions.' },
  { code: 36003, subcode: 2207009, category: 'instagram_media', title: 'Invalid Aspect Ratio', message: 'The submitted image aspect ratio is not supported.', solution: 'Crop image within 4:5 (0.8) to 1.91:1 aspect ratio range.' },
  { code: 36004, subcode: 2207010, category: 'instagram_media', title: 'Caption Too Long', message: 'Caption exceeds maximum limits.', solution: 'Keep caption <= 2,200 characters, <= 30 hashtags, and <= 20 @ tags.' },

  // Audio Swap / Copyright Discovery Errors
  { code: 100, subcode: 9050, category: 'audio_api', title: 'Both user_id and ig_user_id Provided', message: 'Provide either user_id or ig_user_id, not both.', solution: 'Send only one parameter; prefer ig_user_id.' },
  { code: 100, subcode: 9052, category: 'audio_api', title: 'Invalid Purpose for ADS', message: 'Missing or invalid purpose for product=ADS.', solution: 'Set purpose=AUDIO_COPYRIGHT_REPLACEMENT.' },
  { code: 100, subcode: 9054, category: 'audio_api', title: 'Missing ig_media_id', message: 'The ig_media_id parameter is required.', solution: 'Provide the IG media FBID of the Reel whose copyrighted music needs replacing.' },
  { code: 100, subcode: 9055, category: 'audio_api', title: 'No Copyrighted Licensed Music', message: 'This media does not contain copyrighted licensed music.', solution: 'Audio swap discovery is only for Reels flagged for copyrighted music.' },
  { code: 100, subcode: 9056, category: 'audio_api', title: 'Missing audio_replacement_mode', message: 'Missing required parameter audio_replacement_mode.', solution: 'Send audio_replacement_mode as auto, search, or default.' },
  { code: 100, subcode: 9057, category: 'audio_api', title: 'Invalid audio_replacement_mode', message: 'Invalid audio_replacement_mode value.', solution: 'Use one of auto, search, or default.' },
  { code: 100, subcode: 9058, category: 'audio_api', title: 'Missing search_query', message: 'search_query is required when audio_replacement_mode=search.', solution: 'Append a search_query term.' },
  { code: 100, subcode: 9060, category: 'audio_api', title: 'Unexpected search_query', message: 'search_query is only valid when audio_replacement_mode=search.', solution: 'Omit search_query or set audio_replacement_mode=search.' },
  { code: 100, subcode: 9062, category: 'audio_api', title: 'Non-Reel Media Supplied', message: 'The supplied ig_media_id refers to a non-Reel media.', solution: 'Provide the FBID of a Reel.' },
  { code: 100, subcode: 9063, category: 'audio_api', title: 'Invalid Partnership Ad Code', message: 'The supplied partnership_ad_code is invalid or expired.', solution: 'Generate a valid partnership ad code and retry.' },
  { code: 100, subcode: 9064, category: 'audio_api', title: 'Partnership Ad Code Mismatch', message: 'The supplied partnership_ad_code does not match the ig_media_id.', solution: 'Use a partnership_ad_code generated for the same media.' },
  { code: 200, subcode: null, category: 'permissions', title: 'Missing Permission', message: 'The calling app is missing required permissions (e.g., ads_management) for the target.', solution: 'Request and obtain the missing permission for the target user/asset, then retry.' },
  { code: 10, subcode: 9053, category: 'audio_api', title: 'Ads Audio Swap Unavailable', message: 'Ads audio swap discovery is not yet available.', solution: 'Feature is in limited release; contact your Meta partner representative.' },

  // WhatsApp Cloud API Common Error Codes
  { code: 131026, subcode: null, category: 'whatsapp', title: 'Message Undeliverable', message: 'Recipient cannot receive WhatsApp message (not on WhatsApp, blocked, or outdated client).', solution: 'Verify recipient phone number in E.164 format and that they have accepted WhatsApp Terms.' },
  { code: 131047, subcode: null, category: 'whatsapp', title: 'Re-engagement Message Required', message: 'More than 24 hours have passed since the customer last replied.', solution: 'Send an approved WhatsApp message template instead of a free-form text message.' },
  { code: 131051, subcode: null, category: 'whatsapp', title: 'Unsupported Message Type', message: 'The message type is not supported by WhatsApp Cloud API.', solution: 'Use supported types: text, template, image, audio, document, video, interactive.' },
  { code: 132000, subcode: null, category: 'whatsapp', title: 'Template Parameter Count Mismatch', message: 'Number of parameters does not match template definition.', solution: 'Inspect the template via whatsapp_list_templates and pass matching body/header variables.' },
  { code: 133010, subcode: null, category: 'whatsapp', title: 'Phone Number Not Registered', message: 'The WhatsApp phone number is not registered on Cloud API.', solution: 'Complete phone verification and registration in WhatsApp Manager or via WhatsApp Business Tools MCP.' }
];

/**
 * Resolve a Meta Graph API / WhatsApp error code and optional subcode.
 * @param {number|string} code
 * @param {number|string|null} [subcode]
 * @returns {object}
 */
function resolveMetaError(code, subcode) {
  const codeStr = String(code);
  const hasSubcode = subcode !== undefined && subcode !== null && String(subcode) !== '';

  if (hasSubcode) {
    const exact = META_ERROR_CODES.find(
      (e) => String(e.code) === codeStr && String(e.subcode) === String(subcode)
    );
    if (exact) return exact;
  }

  const byCode = META_ERROR_CODES.filter((e) => String(e.code) === codeStr);
  if (byCode.length === 1) return byCode[0];
  if (byCode.length > 1) {
    return {
      code: Number(code),
      subcode: hasSubcode ? Number(subcode) : null,
      title: `Multiple Meta Error Subcodes Found for Code ${code}`,
      message: `Found ${byCode.length} documented variants for error code ${code}.`,
      matches: byCode,
      solution: 'Pass the exact error_subcode from the API response to narrow down the exact root cause.'
    };
  }

  // Also check if someone passed a subcode in the `code` field (e.g. 2207042)
  const bySubcodeOnly = META_ERROR_CODES.find((e) => e.subcode !== null && String(e.subcode) === codeStr);
  if (bySubcodeOnly) return bySubcodeOnly;

  return {
    code: Number(code),
    subcode: hasSubcode ? Number(subcode) : null,
    title: 'Meta Graph API Error',
    message: `Error code ${code}${hasSubcode ? ` (subcode ${subcode})` : ''} not in local quick-lookup table.`,
    solution: 'Search docs/meta-api-reference/instagram-platform/instagram-graph-api/reference/error-codes.md using search_meta_docs or read_meta_doc.'
  };
}

module.exports = {
  META_ERROR_CODES,
  resolveMetaError
};
