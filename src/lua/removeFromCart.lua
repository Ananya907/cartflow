--[[
  removeFromCart.lua — Atomically remove item from cart and restore stock

  KEYS[1] = product:{product_id}
  KEYS[2] = cart:{user_id}
  ARGV[1] = product_id

  Returns:
    0  → item was not in cart
    restored_qty (number) → success
]]

local product_key = KEYS[1]
local cart_key    = KEYS[2]
local product_id  = ARGV[1]

-- Get current quantity in cart
local cart_qty = tonumber(redis.call("HGET", cart_key, product_id) or 0)
if cart_qty == 0 then
  return 0
end

-- Remove from cart and restore stock
redis.call("HDEL", cart_key, product_id)
redis.call("HINCRBY", product_key, "stock", cart_qty)

return cart_qty
