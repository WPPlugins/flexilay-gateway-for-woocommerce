<?php
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

// Preserve the pairing identity (install token + API base + shop domain) so a
// later reinstall re-pairs to the same FlexiLay merchant seamlessly. Wiping the
// install token here is what previously orphaned the merchant: the backend kept
// the old token and rejected the freshly minted one on re-register. The API key
// is intentionally dropped (re-issued on pair).
$flexilay_opts = get_option( 'flexilay_woo_settings', array() );
if ( is_array( $flexilay_opts ) && ! empty( $flexilay_opts ) ) {
	$flexilay_preserved = array(
		'api_base'      => isset( $flexilay_opts['api_base'] ) ? $flexilay_opts['api_base'] : '',
		'shop_domain'   => isset( $flexilay_opts['shop_domain'] ) ? $flexilay_opts['shop_domain'] : '',
		'install_token' => isset( $flexilay_opts['install_token'] ) ? $flexilay_opts['install_token'] : '',
	);
	update_option( 'flexilay_woo_settings', $flexilay_preserved, false );
} else {
	delete_option( 'flexilay_woo_settings' );
}

$flexilay_hooks = array(
	'flexilay_woo_sync_plans',
);

foreach ( $flexilay_hooks as $flexilay_hook ) {
	$flexilay_ts = wp_next_scheduled( $flexilay_hook );
	while ( $flexilay_ts ) {
		wp_unschedule_event( $flexilay_ts, $flexilay_hook );
		$flexilay_ts = wp_next_scheduled( $flexilay_hook );
	}
}
