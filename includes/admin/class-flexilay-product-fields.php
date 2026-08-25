<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit; }

/**
 * Per-product "must be paid by" date (FlexiLay complete-by deadline).
 *
 * Stored as post meta `_flexilay_complete_by` (Y-m-d) on the product. At
 * checkout the gateway takes the EARLIEST valid future date across the
 * order's line items (a mixed cart inherits the tightest deadline) and sends
 * it as `completeBy` on the draft plan — FlexiLay then limits the customer's
 * instalment options so the plan is fully paid on or before that date, or
 * asks for payment in full when the date is too close for instalments.
 */
final class Flexilay_Woo_Product_Fields {

	const META_KEY = '_flexilay_complete_by';

	public static function init(): void {
		add_action( 'woocommerce_product_options_general_product_data', array( __CLASS__, 'render_field' ) );
		add_action( 'woocommerce_admin_process_product_object', array( __CLASS__, 'save_field' ) );
	}

	public static function render_field(): void {
		echo '<div class="options_group">';
		woocommerce_wp_text_input(
			array(
				'id'          => self::META_KEY,
				'label'       => __( 'FlexiLay: must be paid by', 'flexilay-gateway-for-woocommerce' ),
				'type'        => 'date',
				'desc_tip'    => true,
				'description' => __( 'Optional deadline for FlexiLay plans — useful for tickets, events and other date-sensitive items. The customer\'s instalment schedule is limited so the plan is fully paid on or before this date; if the date is too close for instalments, the customer pays in full. When a cart mixes items, the earliest date across all items applies. Leave blank for no deadline. Past dates are ignored.', 'flexilay-gateway-for-woocommerce' ),
			)
		);
		echo '</div>';
	}

	/**
	 * Persist the field from the product-edit save. Runs inside WooCommerce's
	 * product save flow, which has already verified the edit nonce.
	 *
	 * @param WC_Product $product Product being saved.
	 */
	public static function save_field( $product ): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifies the product-save nonce before this hook fires.
		$raw = isset( $_POST[ self::META_KEY ] ) ? sanitize_text_field( wp_unslash( $_POST[ self::META_KEY ] ) ) : '';
		$val = self::sanitize_date( $raw );
		if ( '' === $val ) {
			$product->delete_meta_data( self::META_KEY );
		} else {
			$product->update_meta_data( self::META_KEY, $val );
		}
	}

	/**
	 * Strict Y-m-d validation against the real calendar.
	 *
	 * @param string $raw Raw input.
	 * @return string The Y-m-d string, or '' for anything invalid.
	 */
	public static function sanitize_date( string $raw ): string {
		if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $raw, $m ) ) {
			return '';
		}
		if ( ! checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) ) {
			return '';
		}
		return $raw;
	}

	/**
	 * Earliest valid today-or-future complete-by date across an order's line
	 * items, or '' when none apply. Variation line items are covered via
	 * get_product_id(), which returns the PARENT product id — the field lives
	 * on the parent product.
	 *
	 * @param WC_Order $order Order being paid.
	 * @return string Y-m-d or ''.
	 */
	public static function earliest_for_order( $order ): string {
		$earliest = '';
		$today    = current_time( 'Y-m-d' );
		foreach ( $order->get_items() as $item ) {
			if ( ! is_a( $item, 'WC_Order_Item_Product' ) ) {
				continue;
			}
			$product_id = (int) $item->get_product_id();
			if ( $product_id <= 0 ) {
				continue;
			}
			$val = self::sanitize_date( (string) get_post_meta( $product_id, self::META_KEY, true ) );
			// Y-m-d strings compare correctly as strings; past dates are ignored
			// (FlexiLay's API would null them out anyway — see parseCompleteBy).
			if ( '' === $val || $val < $today ) {
				continue;
			}
			if ( '' === $earliest || $val < $earliest ) {
				$earliest = $val;
			}
		}
		return $earliest;
	}
}
