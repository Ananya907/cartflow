--[[
  clearCart.lua — Atomically clear entire cart and restore all stock

  KEYS[1] = cart:{user_id}

  No ARGV needed — we iterate cart fields and restore each product's stock.

  Returns: number of items cleared
]]

local cart_key = KEYS[1]

-- Get all items in the cart
local items = redis.call("HGETALL", cart_key)
local count = 0

-- items is a flat array: [field1, value1, field2, value2, ...]
for i = 1, #items, 2 do
  local product_id = items[i]
  local qty = tonumber(items[i + 1])
  -- Restore stock for each product
  redis.call("HINCRBY", "product:" .. product_id, "stock", qty)
  count = count + 1
end

-- Delete the cart
if count > 0 then
  redis.call("DEL", cart_key)
end

return count
