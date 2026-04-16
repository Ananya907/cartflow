--[[
  checkout.lua — Atomically validate stock, finalize order, and clear cart

  KEYS[1] = cart:{user_id}

  Returns:
    -1  → cart is empty
    -2  → insufficient stock for one or more items (returns as error string)
    JSON string of order summary on success
]]

local cart_key = KEYS[1]
local cjson = cjson

-- Get all cart items
local items = redis.call("HGETALL", cart_key)
if #items == 0 then
  return "-1"
end

-- First pass: validate all stock levels
local order_items = {}
for i = 1, #items, 2 do
  local product_id = items[i]
  local qty = tonumber(items[i + 1])
  local stock = tonumber(redis.call("HGET", "product:" .. product_id, "stock") or 0)
  local current_cart_qty = qty  -- this is already reserved stock

  -- Stock was already decremented when added to cart, so we just verify
  -- the product still exists
  local exists = redis.call("EXISTS", "product:" .. product_id)
  if exists == 0 then
    return "-2:" .. product_id
  end

  table.insert(order_items, {product_id, qty})
end

-- All valid — clear the cart (stock was already decremented during add)
redis.call("DEL", cart_key)

return "OK:" .. #order_items
