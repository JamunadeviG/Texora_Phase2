// Copyright (c) 2026, JamunadeviG and contributors
// For license information, please see license.txt

frappe.ui.form.on("Gate Pass", {
	async upload_qr(frm) {
        if(frm.scanning) return;
        frm.scanning = true;
        try{
            const payload = await decode_qr(frm.doc.upload_qr);
            console.log(payload)
            const {message:data} = await frappe.call({
                method: 'texora.texora.doctype.gate_pass.gate_pass.process_data',
                args: {payload},
                freeze: true
            });
            await frm.set_value({
                transaction_id: data.transaction_id,
                movement_type: data.movement_type,
                from_warehouse: data.from_warehouse,
                to_warehouse: data.to_warehouse
            });
            frm.clear_table("items");
            for(const item of data.items){
                frm.add_child("items",{
                    "item_code": item.item_code,
                    "scanned_quantity": Number(item.qty),
                    "uom": item.uom
                })
            }
            console.log(data)
            frm.refresh_field("items");
        }catch(error){
            frappe.throw(error.message);
        }finally{
            frm.scanning = false
        }
	}
});

async function decode_qr(url){
    if(!window.jsQR){
        await $.getScript("https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js")
    }

    const res = await fetch(url);
    if(!res.ok){
        frappe.throw("Unable to read the image..!!");
    }
    const img = await createImageBitmap(await res.blob());
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    img.close();

    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const qr = window.jsQR(pixels.data, pixels.width, pixels.height);
    if(!qr) throw new Error("No data in QR");
    return qr.data;
}
