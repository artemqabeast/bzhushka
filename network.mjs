import { BlockList } from 'node:net'

const home=new BlockList()
home.addSubnet('10.0.0.0',8)
home.addSubnet('172.16.0.0',12)
home.addSubnet('192.168.0.0',16)
// Adapters of VPNs and virtual machines (Wintun, TAP, Hyper-V, VirtualBox, VMware): a phone cannot reach them.
const virtual=/^(00:00:00|00:ff|00:15:5d|0a:00:27|00:50:56)/

// The PC's own address in the home network and a check that a phone is in the same network.
export function homeNetwork(interfaces) {
  const all=Object.values(interfaces).flat().filter(i=>i.family==='IPv4' && !i.internal && home.check(i.address))
  const own=all.find(i=>!virtual.test(i.mac)) ?? all[0]
  if(!own) return
  const near=new BlockList()
  near.addSubnet(own.address,Number(own.cidr.split('/')[1]))
  return {address:own.address,has:address=>near.check(address)}
}
