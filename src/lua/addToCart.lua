--[[
  addToCart.lua — Atomically add item to cart and decrement stock

  KEYS[1] = product:{product_id}   (product hash)
  KEYS[2] = cart:{user_id}         (cart hash)
  ARGV[1] = product_id
  ARGV[2] = quantity to add

  Returns:
    -1  → product does not exist
    -2  → insufficient stock
    new_stock (number) → success
]]

local product_key = KEYS[1]
local cart_key    = KEYS[2]
local product_id  = ARGV[1]
local qty         = tonumber(ARGV[2])

-- Check product exists
local exists = redis.call("EXISTS", product_key)
if exists == 0 then
  return -1
end

-- Check current stock
local stock = tonumber(redis.call("HGET", product_key, "stock") or 0)
if stock < qty then
  return -2
end

-- Atomically: decrement stock + add to cart
redis.call("HINCRBY", product_key, "stock", -qty)
redis.call("HINCRBY", cart_key, product_id, qty)

return stock - qty
